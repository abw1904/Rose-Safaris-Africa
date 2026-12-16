"use client";

import SiteNav from "@/components/site-nav";

import { useEffect, useState } from "react";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const interests = ["Wildlife", "Beaches", "Culture", "Food", "Adventure", "Photography", "Relaxation"];
const destinations = ["Nairobi", "Maasai Mara", "Amboseli", "Samburu", "Diani", "Mombasa", "Naivasha", "Mount Kenya"];
const destinationExtras = ["Nightlife & Party", "I’m not sure — help me choose", "Other destination"];

export default function Journey() {
  const [selected, setSelected] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [otherDestination, setOtherDestination] = useState("");
  const [selectedPackage, setSelectedPackage] = useState<string | null>(null);
  const [selectedDeparture, setSelectedDeparture] = useState("");
  const [journeys, setJourneys] = useState<{packageCode:string;title:string;priceMinor:number|null;priceDisplay:"FROM"|"FIXED"|"QUOTE";category:string;summary:string;route:string;inclusions:string[];exclusions:string[]}[]>([]);
  const [configuredJourneyCount, setConfiguredJourneyCount] = useState(0);
  const [fixedDepartures, setFixedDepartures] = useState<{packageCode:string;start:string;end:string;label:string}[]>([]);

  useEffect(() => {
    fetch("/api/curated-journeys").then((r) => r.json()).then((d) => {
      setJourneys(d.journeys ?? []);
      setConfiguredJourneyCount(Number(d.configuredCount ?? 0));
    }).catch(() => {});
    fetch("/api/curated-departures")
      .then((r) => r.json())
      .then((d) => {
        const departures = (d.departures ?? []).map((x: { packageCode: string; startDate: string; endDate: string }) => {
          const start = x.startDate.slice(0, 10);
          const end = x.endDate.slice(0, 10);
          const formatter = new Intl.DateTimeFormat("en-US", {
            timeZone: "Africa/Nairobi",
            month: "long",
            day: "numeric",
            year: "numeric",
          });
          return {
            packageCode: x.packageCode,
            start,
            end,
            label: `${formatter.format(new Date(x.startDate))} – ${formatter.format(new Date(x.endDate))}`,
          };
        });
        const unique = departures.filter((item: {packageCode:string;start:string;end:string;label:string}, index:number, all:{packageCode:string;start:string;end:string;label:string}[]) => all.findIndex((other) => other.packageCode === item.packageCode && other.start === item.start) === index);
        setFixedDepartures(unique);
      })
      .catch(() => {});
  }, []);

  const packageDepartures = selectedPackage ? fixedDepartures.filter((d) => d.packageCode === selectedPackage) : [];
  const selectedJourney = journeys.find((journey) => journey.packageCode === selectedPackage);
  useEffect(() => {
    if (selectedPackage && packageDepartures.length && !packageDepartures.some((d) => d.start + "|" + d.end === selectedDeparture)) {
      setSelectedDeparture(packageDepartures[0].start + "|" + packageDepartures[0].end);
    }
  }, [selectedPackage, fixedDepartures, selectedDeparture]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setStatus("Sending your request…");

    const form = e.currentTarget;
    const data = new FormData(form);

    try {
      const r = await fetch("/api/journey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          email: data.get("email"),
          startDate: data.get("startDate"),
          endDate: data.get("endDate"),
          guests: Number(data.get("guests")),
          travelStyle: data.get("travelStyle"),
          interests: selected.filter((x) => interests.includes(x)),
          destinations: [
            ...selected.filter((x) => destinations.includes(x) || destinationExtras.includes(x)),
            ...(selected.includes("Other destination") && otherDestination.trim()
              ? [`Other destination: ${otherDestination.trim().slice(0, 300)}`]
              : []),
          ],
          notes: data.get("notes"),
          journeyType: selectedPackage ? "CURATED_PACKAGE" : "CUSTOM",
          packageCode: selectedPackage,
          packageName: selectedJourney?.title ?? null,
          packagePriceMinor: selectedJourney?.priceMinor ?? null,
          phone: data.get("phone"),
        }),
      });

      const result = await r.json();
      setStatus(r.ok ? result.message : result.error);

      if (r.ok) {
        window.gtag?.("event", "conversion", {
          send_to: "AW-18477008318/vqcRCLO02YcdEL6Lw-pE",
        });

        form.reset();
        setSelected([]);
        setOtherDestination("");
        setSelectedPackage(null);
      }
    } catch {
      setStatus("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="journey-page">
      <SiteNav variant="back" backHref="/" backLabel="← Back" />

      {journeys.length > 0 ? <section className="journey-curated">
        <div className="journey-curated-intro">
          <p className="eyebrow dark">CURATED ROSE JOURNEYS</p>
          <h2>Your journey, <em>your way.</em></h2>
          <p>Choose one of our curated journeys, or continue below to design something entirely your own.</p>
        </div>
        <div className="journey-propositions">
          {journeys.map((journey) => {
            const departures = fixedDepartures.filter((departure) => departure.packageCode === journey.packageCode);
            const isSelected = selectedPackage === journey.packageCode;
            return <article className={isSelected ? "journey-proposition selected" : "journey-proposition"} key={journey.packageCode}>
              <div className="journey-proposition-top"><span>{journey.category}</span><strong>{journey.priceDisplay==="QUOTE"||journey.priceMinor===null?"Request a quotation":<>{journey.priceDisplay==="FROM"?"From ":""}${(journey.priceMinor / 100).toLocaleString("en-US")} <small>PP</small></>}</strong></div>
              <h3>{journey.title}</h3>
              <p>{journey.summary}</p>
              <div className="journey-proposition-route">{journey.route}</div>
              {(journey.inclusions.length > 0 || journey.exclusions.length > 0) && <section className="journey-inclusions" aria-label={journey.title + " price inclusions"}>
                <div className="journey-inclusions-heading">
                  <span className="eyebrow dark">{journey.priceDisplay==="QUOTE"?"A PRIVATE JOURNEY":journey.priceDisplay==="FROM"?"STARTING PRICE":"INDICATIVE PRICE"}</span>
                  <strong>Journey details</strong>
                  <p>{journey.priceDisplay==="QUOTE"?"Explore the journey details, then request a personal quotation from our team.":"Review what is included. Final pricing is confirmed against your dates, party size and availability."}</p>
                </div>
                <details>
                  <summary>View inclusions &amp; exclusions</summary>
                  <div className="journey-inclusions-content">
                    {journey.inclusions.length > 0 && <div><h4>Included in your journey</h4><ul>{journey.inclusions.map((item) => <li key={item}>{item}</li>)}</ul></div>}
                    {journey.exclusions.length > 0 && <div><h4>Not included</h4><ul>{journey.exclusions.map((item) => <li key={item}>{item}</li>)}</ul></div>}
                  </div>
                </details>
              </section>}
              <div className="journey-proposition-departure">
                <span className="eyebrow dark">DEPARTURE DATES</span>
                {departures.length === 0 ? <p className="fine">No fixed departures are currently published. Please design a journey below.</p> : <strong>{isSelected ? "Select your preferred departure" : departures.length + " scheduled departure" + (departures.length === 1 ? "" : "s")}</strong>}
                {isSelected && departures.length > 1 && <select aria-label={"Choose " + journey.title + " departure"} value={selectedDeparture} onChange={(e) => setSelectedDeparture(e.target.value)}>
                  {departures.map((departure) => <option key={departure.start + "|" + departure.end} value={departure.start + "|" + departure.end}>{departure.label}</option>)}
                </select>}
                {isSelected && departures.length === 1 && <p>{departures[0].label}</p>}
              </div>
              <button type="button" className="button button-dark" disabled={departures.length === 0} onClick={() => {
                if (isSelected) { setSelectedPackage(null); setSelectedDeparture(""); }
                else { setSelectedPackage(journey.packageCode); setSelectedDeparture(departures[0].start + "|" + departures[0].end); }
              }}>{isSelected ? "Selected · Click to remove" : "Choose this journey"}</button>
            </article>;
          })}
        </div>
        <div className="journey-departure-picker">
          <div><span className="eyebrow dark">YOUR JOURNEY</span><strong>{selectedJourney ? "Curated journey selected" : "Design something entirely your own"}</strong><small>{selectedJourney ? "Your selected offer and departure will be included with your enquiry." : "The standard journey planner is always available below."}</small></div>
          <button type="button" className="button button-outline-dark" onClick={() => { setSelectedPackage(null); setSelectedDeparture(""); }}>Design your own journey ↓</button>
        </div>
      </section> : configuredJourneyCount > 0 ? <section className="journey-curated journey-curated-empty" aria-live="polite">
        <div className="journey-empty-editorial">
          <p className="eyebrow dark">ROSE SAFARIS AFRICA</p>
          <h2>No curated safaris<br /><em>at the moment.</em></h2>
          <p>Every journey can still be designed around you. Tell us what you have in mind and we will create a private itinerary.</p>
          <a className="button button-dark" href="#journey-form">Design Your Journey</a>
        </div>
      </section> : null}
      <section className="journey-wrap" id="journey-form">
        <div className="journey-intro">
          <p className="eyebrow dark">DESIGN YOUR JOURNEY</p>
          <h1>Tell us how you<br /><em>want to experience Kenya.</em></h1>
          <p>
            Start with the essentials. Our team will turn your ideas into a private itinerary
            and confirm the details with you before payment.
          </p>
          <div className="journey-assurance">
            <span>PRIVATE</span>
            <span>PERSONAL</span>
            <span>LOCAL</span>
          </div>
        </div>

        <form className="journey-form" onSubmit={submit}>
          {selectedPackage ? (
            <div className="form-section journey-selected-package">
              <label>Selected Rose journey</label>
              <div className="journey-selection-line"><strong>{selectedJourney?.title}</strong><span>{selectedJourney?.priceDisplay==="QUOTE"||selectedJourney?.priceMinor===null?"Request a quotation":(selectedJourney?.priceDisplay==="FROM"?"From ":"")+"$"+(selectedJourney!.priceMinor! / 100).toLocaleString("en-US")+" pp"}</span></div>
              <input type="hidden" name="startDate" value={selectedDeparture.split("|")[0]} />
              <input type="hidden" name="endDate" value={selectedDeparture.split("|")[1]} />
            </div>
          ) : (
            <div className="form-section">
              <label>When are you travelling?</label>
              <div className="form-row">
                <input name="startDate" type="date" required />
                <input name="endDate" type="date" required />
              </div>
            </div>
          )}

          <div className="form-section">
            <label>Who is travelling?</label>
            <div className="form-row">
              <input name="guests" type="number" min="1" max="100" defaultValue="2" required />
              <select name="travelStyle" defaultValue="COMFORT">
                <option value="BUDGET">Budget</option>
                <option value="COMFORT">Comfort</option>
                <option value="LUXURY">Luxury</option>
                <option value="ADVENTURE">Adventure</option>
                <option value="CUSTOM">Custom</option>
              </select>
            </div>
          </div>

          <div className="form-section">
            <label>What do you want to experience?</label>
            <div className="chips">
              {interests.map((x) => (
                <button
                  type="button"
                  className={selected.includes(x) ? "chip active" : "chip"}
                  onClick={() => setSelected((s) => s.includes(x) ? s.filter((v) => v !== x) : [...s, x])}
                  key={x}
                >
                  {x}
                </button>
              ))}
            </div>
          </div>

          <div className="form-section">
            <label>Where would you like to go?</label>
            <div className="chips">
              {[...destinations, ...destinationExtras].map((x) => (
                <button
                  type="button"
                  className={selected.includes(x) ? "chip active" : "chip"}
                  onClick={() => setSelected((s) => s.includes(x) ? s.filter((v) => v !== x) : [...s, x])}
                  key={x}
                >
                  {x}
                </button>
              ))}
            </div>
          </div>

          <div className="form-section">
            {selected.includes("Other destination") && (
              <div className="form-section">
                <label htmlFor="other-destination">Tell us where you would like to go</label>
                <input
                  id="other-destination"
                  value={otherDestination}
                  onChange={(e) => setOtherDestination(e.target.value)}
                  placeholder="Country, city, park, island or region"
                  maxLength={300}
                  required
                />
              </div>
            )}
            <label htmlFor="journey-notes">Tell us about the journey you would like to have (optional)</label>
            <textarea
              id="journey-notes"
              name="notes"
              rows={5}
              placeholder="Tell us about the kind of journey you have in mind — the experiences, pace, occasion, people travelling, or anything else that matters to you..."
            />
            <div className="form-row">
              <input name="name" autoComplete="name" required placeholder="Your name" />
              <input name="email" type="email" autoComplete="email" required placeholder="Email address" />
            </div>
            <label htmlFor="journey-phone">Phone number (include your country code)</label>
            <input id="journey-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue="+254" placeholder="+254 7XX XXX XXX" pattern="\\+[1-9][0-9]{7,14}" title="Enter your full international number, beginning with + and your country code." required />
            <p className="fine">We use this number only to discuss your itinerary and booking request. Replace +254 with your own country code if needed.</p>
          </div>

          <button className="button button-dark submit" type="submit" disabled={loading}>
            {loading ? "Sending…" : "Request my itinerary →"}
          </button>
          {status && <p className="fine status">{status}</p>}
          <p className="fine">No payment is taken at this stage. We confirm your itinerary and price with you first.</p>
        </form>
      </section>
    </main>
  );
}
