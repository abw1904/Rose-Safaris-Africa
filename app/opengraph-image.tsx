import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Rose Safaris Africa — Private Kenya Safaris & Bespoke Journeys";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 82px",
          background: "#171713",
          color: "#f4f0e8",
          fontFamily: "Georgia, serif",
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 22,
            letterSpacing: "0.28em",
            textTransform: "uppercase",
          }}
        >
          ROSE SAFARIS AFRICA
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ display: "flex", fontSize: 68, lineHeight: 1.05 }}>
            Private Kenya
          </div>
          <div style={{ display: "flex", fontSize: 68, lineHeight: 1.05, fontStyle: "italic" }}>
            safaris &amp; bespoke journeys.
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 14,
              fontFamily: "Arial, sans-serif",
              fontSize: 25,
              color: "#c8c1b2",
            }}
          >
            Wildlife · Coast · Culture · Adventure
          </div>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontFamily: "Arial, sans-serif",
            fontSize: 18,
            letterSpacing: "0.12em",
            color: "#c8c1b2",
          }}
        >
          <span>ROSESAFARISAFRICA.COM</span>
          <span>KENYA</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
