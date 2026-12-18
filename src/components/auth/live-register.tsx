import Link from "next/link";
import { ArrowRight, HeartHandshake, Users } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";

const STEPS = [
  {
    icon: HeartHandshake,
    title: "Food donor",
    text: "Add food straight away. An administrator checks every listing before anyone can see it.",
  },
  {
    icon: Users,
    title: "Food recipient",
    text: "Choose your organisation. An administrator approves your request before you can reserve food.",
  },
];

/** How to join when real sign-in is configured: with a Google account, on the login page. */
export function LiveRegister() {
  return (
    <div className="container-page">
      <div className="mx-auto max-w-2xl py-10 md:py-16">
        <h1 className="text-center text-h1 text-ink">Create your account</h1>
        <p className="mt-2 text-center text-small text-muted">
          Join with your Google account. Your name comes from Google, and you choose your role the first time you sign in.
        </p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {STEPS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="card p-4">
              <Icon className="h-5 w-5 text-primary" aria-hidden />
              <h2 className="mt-2 text-label font-semibold text-ink">{title}</h2>
              <p className="mt-1 text-small text-muted">{text}</p>
            </li>
          ))}
        </ul>
        <div className="mt-6 text-center">
          <Link href="/login" className={buttonStyles()}>
            Continue to sign in <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}
