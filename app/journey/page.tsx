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
  const [selectedPackage, setSelectedPackage] = useState<"CLASSIC_3000" | "SKY_5500" | null>(null);
  const [selectedDeparture, setSelectedDeparture] = useState("2026-12-21|2026-12-27");

  const [fixedDepartures, setFixedDepartures] = useState<{packageCode:"CLASSIC_3000" | "SKY_5500";start:string;end:string;label:string}[]>([]);

  useEffect(() => {
    fetch("/api/curated-departures")
      .then((r) => r.json())
      .then((d) => {
        const departures = (d.departures ?? []).map((x: { packageCode: string; startDate: string; endDate: string }) => {
          const start = x.startDate.slice(0, 10);
          const end = x.endDate.slice(0, 10);
          const formatter = new Intl.DateTimeFormat("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
          });
          return {
            packageCode: x.packageCode as "CLASSIC_3000" | "SKY_5500",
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
          packageName: selectedPackage === "CLASSIC_3000" ? "Classic Kenya Safari" : selectedPackage === "SKY_5500" ? "Rose Sky Safari" : null,
          packagePriceMinor: selectedPackage === "CLASSIC_3000" ? 300000 : selectedPackage === "SKY_5500" ? 550000 : null,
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

      <section className="journey-curated">
        <div className="journey-curated-intro">
          <p className="eyebrow dark">CURATED ROSE JOURNEYS · 2026 / 2027</p>
          <h2>Your journey, <em>your way.</em></h2>
          <p>Choose a Rose-curated fixed departure, or continue below to design something entirely your own.</p>
        </div>
        <div className="journey-propositions">
          <article className={selectedPackage === "CLASSIC_3000" ? "journey-proposition selected" : "journey-proposition"}>
            <div className="journey-proposition-top"><span>01 · OVERLAND</span><strong>$3,000 <small>PP</small></strong></div>
            <h3>Classic Kenya Safari</h3>
            <p>Seven days across Kenya's defining landscapes, primarily overland.</p>
            <div className="journey-proposition-route">Maasai Mara <i>→</i> Lake Nakuru <i>→</i> Lake Naivasha <i>→</i> Amboseli</div>
            <section className="journey-inclusions" aria-label="Classic Kenya Safari price inclusions">
              <div className="journey-inclusions-heading">
                <span className="eyebrow dark">ONE CLEAR PRICE</span>
                <strong>All-inclusive safari</strong>
                <p>Accommodation, meals, road travel and the planned safari experiences are included in your $3,000 per-person price.</p>
              </div>
              <details>
                <summary>View inclusions &amp; exclusions</summary>
                <div className="journey-inclusions-content">
                  <div>
                    <h4>Included in your safari</h4>
                    <ul>
                      <li>Accommodation for the 7-day, 6-night itinerary</li>
                      <li>Meals throughout the itinerary</li>
                      <li>Road transport between destinations and scheduled transfers</li>
                      <li>Guided game drives and safari activities in the itinerary</li>
                      <li>Applicable national park and conservancy fees</li>
                      <li>Local trip coordination by Rose Safaris Africa</li>
                    </ul>
                  </div>
                  <div>
                    <h4>Not included</h4>
                    <ul>
                      <li>International flights to and from Kenya</li>
                      <li>Kenya visa or other entry requirements</li>
                      <li>Travel insurance</li>
                      <li>Gratuities and personal purchases</li>
                      <li>Optional activities not listed in the itinerary</li>
                    </ul>
                  </div>
                </div>
              </details>
            </section>
            <div className="journey-proposition-departure">
              <span className="eyebrow dark">SELECT DEPARTURE DATE</span>
              {selectedPackage === "CLASSIC_3000" && packageDepartures.length > 1 && (
                <select aria-label="Choose Classic Kenya Safari departure" value={selectedDeparture} onChange={(e) => setSelectedDeparture(e.target.value)}>
                  {packageDepartures.map((d) => <option key={d.start + "|" + d.end} value={d.start + "|" + d.end}>{d.label}</option>)}
                </select>
              )}
            </div>
            <button type="button" className="button button-dark" onClick={() => setSelectedPackage((current) => current === "CLASSIC_3000" ? null : "CLASSIC_3000")}>{selectedPackage === "CLASSIC_3000" ? "Selected · Click to remove" : "Choose this journey"}</button>
          </article>
          <article className={selectedPackage === "SKY_5500" ? "journey-proposition selected" : "journey-proposition"}>
            <div className="journey-proposition-top"><span>02 · AVIATION-LED</span><strong>$5,500 <small>PP</small></strong></div>
            <h3>Rose Sky Safari</h3>
            <p>A seven-day premium journey combining safari by road with carefully chosen bush aviation.</p>
            <div className="journey-proposition-route">Maasai Mara <i>→</i> Amboseli <i>→</i> Lake Nakuru</div>
            <section className="journey-inclusions" aria-label="Rose Sky Safari price inclusions">
              <div className="journey-inclusions-heading">
                <span className="eyebrow dark">ONE CLEAR PRICE</span>
                <strong>All-inclusive, including safari flights</strong>
                <p>Your $5,500 per-person price includes the specified bush and charter flights as well as the planned safari experience.</p>
              </div>
              <details>
                <summary>View inclusions &amp; exclusions</summary>
                <div className="journey-inclusions-content">
                  <div>
                    <h4>Included in your safari</h4>
                    <ul>
                      <li>Accommodation for the 7-day, 6-night itinerary</li>
                      <li>Meals throughout the itinerary</li>
                      <li>Bush flight from the Maasai Mara to Amboseli</li>
                      <li>Charter flight from Amboseli to Lake Nakuru</li>
                      <li>Charter flight from Lake Nakuru to Nairobi</li>
                      <li>Ground transfers and scheduled safari transport</li>
                      <li>Guided game drives and safari activities in the itinerary</li>
                      <li>Applicable national park and conservancy fees</li>
                      <li>Local trip coordination by Rose Safaris Africa</li>
                    </ul>
                  </div>
                  <div>
                    <h4>Not included</h4>
                    <ul>
                      <li>International flights to and from Kenya</li>
                      <li>Kenya visa or other entry requirements</li>
                      <li>Travel insurance</li>
                      <li>Gratuities and personal purchases</li>
                      <li>Optional activities not listed in the itinerary</li>
                    </ul>
                  </div>
                </div>
              </details>
            </section>
            <div className="journey-proposition-departure">
              <span className="eyebrow dark">SELECT DEPARTURE DATE</span>
              {selectedPackage === "SKY_5500" && packageDepartures.length > 1 && (
                <select aria-label="Choose Rose Sky Safari departure" value={selectedDeparture} onChange={(e) => setSelectedDeparture(e.target.value)}>
                  {packageDepartures.map((d) => <option key={d.start + "|" + d.end} value={d.start + "|" + d.end}>{d.label}</option>)}
                </select>
              )}
            </div>
            <button type="button" className="button button-dark" onClick={() => setSelectedPackage((current) => current === "SKY_5500" ? null : "SKY_5500")}>{selectedPackage === "SKY_5500" ? "Selected · Click to remove" : "Choose this journey"}</button>
          </article>
        </div>
        <div className="journey-departure-picker">
          <div>
            <span className="eyebrow dark">FIXED DEPARTURE</span>
            <strong>{selectedPackage ? "Departure selected above" : "Choose a curated journey above"}</strong>
            <small>{selectedPackage ? "7 days · 6 nights · Subject to final confirmation by our team" : "Choose a journey above to select your departure date."}</small>
          </div>
          <button type="button" className="button button-outline-dark" onClick={() => setSelectedPackage(null)}>Design something entirely your own ↓</button>
        </div>
      </section>

      <section className="journey-wrap">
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
              <div className="journey-selection-line"><strong>{selectedPackage === "CLASSIC_3000" ? "Classic Kenya Safari" : "Rose Sky Safari"}</strong><span>{selectedPackage === "CLASSIC_3000" ? "$3,000" : "$5,500"} pp</span></div>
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
              <input name="name" required placeholder="Your name" />
              <input name="email" type="email" required placeholder="Email address" />
            </div>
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
