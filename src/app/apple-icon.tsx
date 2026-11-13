import { ImageResponse } from "next/og";

export const runtime = "edge";
export const size = {
  width: 180,
  height: 180,
};
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          fontSize: 78,
          background: "linear-gradient(135deg, #0E131F 0%, #1A2234 100%)",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          color: "#FF5400",
          borderRadius: "38px",
          fontWeight: 900,
          fontFamily: "sans-serif",
          border: "4px solid #FF5400",
        }}
      >
        <span style={{ color: "#FFFFFF", fontSize: 62 }}>HKN</span>
        <span style={{ color: "#FF5400", fontSize: 24, letterSpacing: 4, marginTop: -4 }}>PORTAL</span>
      </div>
    ),
    {
      ...size,
    }
  );
}
