import { ImageResponse } from "next/og";

export const runtime = "edge";
export const size = {
  width: 192,
  height: 192,
};
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          fontSize: 84,
          background: "linear-gradient(135deg, #FF5400 0%, #D83A00 100%)",
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "white",
          borderRadius: "36px",
          fontWeight: 900,
          fontFamily: "sans-serif",
          boxShadow: "inset 0 2px 4px rgba(255,255,255,0.4)",
        }}
      >
        HKN
      </div>
    ),
    {
      ...size,
    }
  );
}
