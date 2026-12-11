import Script from "next/script";

/** Google tag (GTM-KW9CL4QF), on the client-facing pages only: /start and the client quote (not the PDF). */
export const GOOGLE_TAG_ID = "GTM-KW9CL4QF";

export function GoogleTag() {
  return (
    <>
      <Script id="google-tag" src={`https://www.googletagmanager.com/gtm.js?id=${GOOGLE_TAG_ID}`} strategy="afterInteractive" />
      <Script id="google-tag-init" strategy="afterInteractive">
        {"window.dataLayer = window.dataLayer || [];\nfunction gtag(){dataLayer.push(arguments);}\ngtag('js', new Date());"}
      </Script>
    </>
  );
}
