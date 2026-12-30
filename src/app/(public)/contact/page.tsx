import { GraduationCap, Mail, MapPin } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import { CONTACT_EMAIL } from "@/lib/contact";

export const metadata = { title: "Contact | Smart Food Waste Exchange Platform" };

export default function ContactPage() {
  return (
    <>
      <section className="hero-glow border-b border-line">
        <div className="container-page py-10 md:py-14">
          <span className="text-caption font-semibold uppercase tracking-wider text-secondary">Contact</span>
          <h1 className="mt-2 text-[32px] font-bold leading-tight text-ink md:text-[42px]">
            We would love to hear from you.
          </h1>
          <p className="mt-2 max-w-2xl text-body text-muted">
            Do you have a question about donating or finding food, your account, or working with us?
            Please send an email.
          </p>
        </div>
      </section>

      <section className="container-page py-10 md:py-14">
        <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr] lg:items-start">
          <div className="card p-5 md:p-7">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-lightgreen text-primary">
              <Mail className="h-5 w-5" aria-hidden />
            </span>
            <h2 className="mt-4 text-h2 text-ink">Send an email</h2>
            <p className="mt-2 break-all text-body font-semibold text-ink">{CONTACT_EMAIL}</p>
            <p className="mt-2 max-w-md text-small text-muted">
              The button opens your email app. If it does not open, copy the address above. This is a
              student project, so a reply can take a few days.
            </p>
            <a href={`mailto:${CONTACT_EMAIL}`} className={buttonStyles("primary", "lg", "mt-5 w-full gap-2 sm:w-auto")}>
              <Mail className="h-4 w-4" aria-hidden /> Write an email
            </a>
            <p className="mt-5 border-t border-line pt-4 text-caption text-muted">
              Please do not use this email in an emergency. If someone feels ill after eating, contact a
              doctor or call 999.
            </p>
          </div>

          <div className="space-y-3">
            <div className="card flex gap-3 p-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lightgreen text-primary">
                <MapPin className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <h2 className="text-label font-semibold text-ink">Location</h2>
                <p className="text-small text-muted">North South University</p>
                <p className="text-small text-muted">Bashundhara R/A, Dhaka 1229, Bangladesh</p>
              </div>
            </div>
            <div className="rounded-2xl border border-[#C6DFD0] bg-lightgreen p-4">
              <p className="flex items-center gap-2 text-label font-semibold text-primary">
                <GraduationCap className="h-4 w-4" aria-hidden /> Student project
              </p>
              <p className="mt-1 text-caption text-muted">
                This website began as a CSE 327 project at North South University. Some of the food and
                users on it are sample data.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
