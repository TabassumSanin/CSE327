#!/usr/bin/env python3
"""Generate a random password and a PostgreSQL SCRAM-SHA-256 verifier for it.

TEST-ENV-03 session 3, D5. Run it in your own terminal:

    python3 scripts/make_scram_verifier.py            # real password + ALTER ROLE line
    python3 scripts/make_scram_verifier.py --self-test # check the maths, no password

Only the verifier goes into the SQL Editor. The verifier cannot be used to log
in, so the plaintext password never sits in SQL Editor history. Save the
password in your password manager, then clear the terminal. Nothing is written
to disk.

Standard library only. The password uses letters and digits only, so
PostgreSQL's SASLprep normalisation leaves it unchanged.
"""

import base64
import hashlib
import hmac
import secrets
import string
import sys

ITERATIONS = 4096  # PostgreSQL's default scram_iterations
SALT_BYTES = 16    # same salt length PostgreSQL uses
PASSWORD_LENGTH = 32
ROLE = "app_backend"


def _keys(password: str, salt: bytes, iterations: int):
    salted = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    client_key = hmac.new(salted, b"Client Key", hashlib.sha256).digest()
    stored_key = hashlib.sha256(client_key).digest()
    server_key = hmac.new(salted, b"Server Key", hashlib.sha256).digest()
    return client_key, stored_key, server_key


def verifier(password: str, salt: bytes, iterations: int = ITERATIONS) -> str:
    _, stored_key, server_key = _keys(password, salt, iterations)
    b64 = lambda b: base64.b64encode(b).decode("ascii")
    return f"SCRAM-SHA-256${iterations}:{b64(salt)}${b64(stored_key)}:{b64(server_key)}"


def self_test() -> bool:
    """RFC 7677 section 3 example: user "user", password "pencil"."""
    salt = base64.b64decode("W22ZaJ0SNY7soEsUEjb6gQ==")
    client_key, stored_key, server_key = _keys("pencil", salt, 4096)
    nonce = "rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0"
    auth_message = (
        "n=user,r=rOprNGfwEbeRWgbNEkqO,"
        f"r={nonce},s=W22ZaJ0SNY7soEsUEjb6gQ==,i=4096,"
        f"c=biws,r={nonce}"
    ).encode("ascii")
    client_sig = hmac.new(stored_key, auth_message, hashlib.sha256).digest()
    proof = bytes(a ^ b for a, b in zip(client_key, client_sig))
    server_sig = hmac.new(server_key, auth_message, hashlib.sha256).digest()
    ok_proof = base64.b64encode(proof).decode() == "dHzbZapWIk4jUhN+Ute9ytag9zjfMHgsqmmiz7AndVQ="
    ok_sig = base64.b64encode(server_sig).decode() == "6rriTRBi23WpRR/wtup+mMhUZUn/dB5nLTJRsjl95G4="
    print(f"client proof matches RFC 7677:     {ok_proof}")
    print(f"server signature matches RFC 7677: {ok_sig}")
    return ok_proof and ok_sig


def main() -> int:
    if "--self-test" in sys.argv[1:]:
        return 0 if self_test() else 1

    alphabet = string.ascii_letters + string.digits
    password = "".join(secrets.choice(alphabet) for _ in range(PASSWORD_LENGTH))
    line = f"ALTER ROLE {ROLE} PASSWORD '{verifier(password, secrets.token_bytes(SALT_BYTES))}';"

    print()
    print("1) Save this password in your password manager as \"CSE327 test - app_backend\":")
    print()
    print(f"   {password}")
    print()
    print("2) Run this line in a new SQL Editor tab (test project mvmwdbmipymmevoidbyf):")
    print()
    print(f"   {line}")
    print()
    print("3) Then clear this terminal (type: clear). Do not paste either value into chat.")
    print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
