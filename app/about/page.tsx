import type { Metadata } from "next";
import SiteNav from "@/components/site-nav";
import Link from "next/link";

export const metadata: Metadata = {
  title: "About Rose Safaris Africa | Bespoke Kenya Safari Journeys",
  description:
    "Rose Safaris Africa designs private, bespoke Kenya safari journeys with local expertise, carefully chosen stays, seamless logistics and personal service.",
  alternates: { canonical: "/about" },
};

export default function About() {
  return (
    <main>
      <SiteNav variant="back" />

      <section className="page-hero">
        <p className="eyebrow dark">ABOUT ROSE SAFARIS AFRICA</p>
        <h1>Kenya, <em>considered.</em></h1>
        <p>
          Bespoke private journeys for travellers who want more than a
          standard safari itinerary.
        </p>
      </section>

      <section className="section">
        <div className="feature-grid">
          <div>
            <span>01</span>
            <h3>Tailored by design</h3>
            <p>
              We do not believe in forcing exceptional travel into a template.
              Every journey is shaped around your time, interests, pace and
              the way you want to experience Kenya.
            </p>
          </div>
          <div>
            <span>02</span>
            <h3>Rooted in Kenya</h3>
            <p>
              Our perspective is local. From the landscapes we recommend to
              the way each transfer is timed, we focus on the details that
              make a journey feel natural, unhurried and distinctly Kenyan.
            </p>
          </div>
          <div>
            <span>03</span>
            <h3>Quietly looked after</h3>
            <p>
              From your first enquiry to the final arrangements, one team
              keeps the journey moving. Your itinerary, quote, booking,
              payments and travel details remain together in your private
              journey space.
            </p>
          </div>
        </div>
      </section>

      <section className="statement">
        <div>
          <p className="eyebrow">THE ROSE STANDARD</p>
          <h2>
            Thoughtful routes.
            <br />
            <em>Exceptional stays.</em>
          </h2>
          <p>
            The difference is rarely one spectacular moment. It is the
            judgement behind the whole journey: where to spend the extra
            night, when to move on, which property suits the occasion, how
            to connect the parks, and when to leave the itinerary open.
            We curate those decisions so you can simply enjoy being there.
          </p>
          <Link className="button button-light" href="/journey">
            Begin your journey
          </Link>
        </div>
      </section>

      <section className="section">
        <div className="journey-intro">
          <p className="eyebrow dark">WHY ROSE</p>
          <h2>
            Personal service,
            <br />
            <em>without the theatre.</em>
          </h2>
          <p>
            We are building Rose Safaris Africa around a simple principle:
            luxury should feel considered rather than complicated. That means
            clear communication, carefully chosen experiences, responsive
            coordination and an itinerary that belongs to you.
          </p>
          <p>
            Whether you are coming to Kenya for your first safari, returning
            for a deeper experience, travelling as a couple, with family, or
            marking a special occasion, we begin with what matters to you and
            build from there.
          </p>
        </div>
      </section>

      <section className="statement">
        <div>
          <p className="eyebrow">READY WHEN YOU ARE</p>
          <h2>
            Your Kenya.
            <br />
            <em>Your way.</em>
          </h2>
          <p>
            Tell us what you have in mind. We will take it from there.
          </p>
          <Link className="button button-light" href="/journey">
            Plan your journey
          </Link>
        </div>
      </section>
    </main>
  );
}
