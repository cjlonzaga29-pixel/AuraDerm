import type { Metadata } from "next";
import Image from "next/image";
import { ScrollStage } from "@/components/scroll/ScrollStage";
import { SimpleFooter } from "@/components/site/SimpleFooter";
import { Container } from "@/components/ui/Container";
import { DisplayHeading } from "@/components/ui/DisplayHeading";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: "Coming soon · AuraDerm Botanicals",
};

// What the public sees at "/" until the store opens (proxy.ts). Same stage and
// composition as the homepage hero: below lg the copy splits around the bottle,
// from lg it sits in the dark canopy on the left.
export default function ComingSoonPage() {
  const { comingSoon } = site;
  return (
    <>
      <ScrollStage
        hero1280Src="/stage/hero-1280.mp4"
        heroMobileSrc="/stage/hero-mobile.mp4"
        posterSrc="/stage/poster.webp"
      />
      <main className="flex flex-1 flex-col overflow-x-clip" data-testid="coming-soon">
        <Container className="flex flex-1 flex-col">
          <div className="flex flex-1 flex-col justify-between gap-16 pt-8 pb-10 lg:justify-center lg:gap-8 lg:py-16">
            <div className="text-scrim flex max-w-88 flex-col gap-6 md:max-w-md lg:max-w-108 lg:gap-8 xl:max-w-128">
              <Image
                src="/brand/auraderm-logo.png"
                alt={site.brand}
                width={140}
                height={150}
                loading="eager"
                className="h-24 w-auto self-start object-contain lg:h-36"
              />
              <DisplayHeading level="h1" accent={comingSoon.accentWord}>
                {comingSoon.headline}
              </DisplayHeading>
            </div>
            <p className="text-scrim max-w-88 font-sans text-base leading-relaxed text-cream md:max-w-md lg:max-w-108 lg:text-lg xl:max-w-120">
              {comingSoon.body}
            </p>
          </div>
        </Container>
      </main>
      <SimpleFooter />
    </>
  );
}
