import { buildDocumentHeader, DOCUMENT_HEADER, type HeaderParty } from "@/lib/document-header";
import type { PreparedLogo } from "@/lib/org-logo";

export function DocumentHeaderPreview({ business, logo }: { business: HeaderParty; logo: PreparedLogo | null }) {
  const scene = buildDocumentHeader(business, {
    company: "Example Customer", address: "12 High Street\nLondon\nAB1 2CD", phone: "01234 567890", email: "customer@example.com", account_type: "credit", account_code: "T12345",
  }, logo);
  return <svg role="img" aria-label="Invoice header preview" viewBox={`0 0 ${DOCUMENT_HEADER.width} ${DOCUMENT_HEADER.height}`} className="document-header-preview w-full overflow-visible">
    {scene.boxes.map(box => <g key={box.x}>
      {box.width === DOCUMENT_HEADER.sideWidth && <><rect x={box.x} width={box.width} height={5} className="document-header-shade" /><line x1={box.x} x2={box.x + box.width} y1={5} y2={5} /></>}
      <rect x={box.x} width={box.width} height={DOCUMENT_HEADER.height} fill="none" />
    </g>)}
    {scene.texts.map((text, index) => <text key={index} x={text.x} y={text.y} fontSize={text.size / (72 / 25.4)} fontWeight={text.bold ? 700 : 400}>{text.text}</text>)}
    {scene.logo && <image aria-label="Logo preview" href={scene.logo.dataUrl} x={scene.logo.x} y={scene.logo.y} width={scene.logo.width} height={scene.logo.height} />}
  </svg>;
}