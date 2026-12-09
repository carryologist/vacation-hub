import Link from "next/link";
import PlanningCards from "@/components/PlanningCards";
import Image from "next/image";
import { redirect } from "next/navigation";
import Countdown from "../components/countdown";
import GoogleMapsWidget from "../components/GoogleMapsWidget";
import { getConfig } from "@/lib/config";
import HeroImageEditor from "@/components/HeroImageEditor";

export const dynamic = 'force-dynamic';

export default async function Home() {
  const config = await getConfig();

  if (!config) {
    redirect("/setup");
  }

  const {
    tripName,
    tagline,
    destination,
    startDate,
    endDate,
    heroImageUrl,
    lodgings,
  } = config;

  const firstAddress = lodgings?.[0]?.address ?? null;

  return (
    <div className="space-y-16">
      {/* Hero Section */}
      <section className="relative min-h-[60vh] md:min-h-[85vh] w-full overflow-hidden image-hero animate-fade-in">
        {heroImageUrl && (
          <Image
            src={heroImageUrl}
            alt={`${tripName} — ${destination}`}
            fill
            priority
            className="object-cover object-center"
          />
        )}
        <div className="absolute inset-0 hero-overlay"></div>
        <div className="absolute inset-0 flex items-center justify-center hero-content py-8">
          <div className="text-center text-white px-6 max-w-4xl animate-slide-up">
            <div style={{ marginBottom: "3rem", marginTop: "2rem" }}>
              <div
                className="badge badge-white text-shadow font-display"
                style={{ letterSpacing: "0.05em" }}
              >
                {startDate} – {endDate} · {destination.toUpperCase()}
              </div>
            </div>
            <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight mb-4 text-shadow">
              {tripName}
            </h1>
            <p className="text-lg sm:text-xl lg:text-2xl opacity-95 mb-8 text-shadow max-w-3xl mx-auto">
              {tagline}
            </p>
            {/* Countdown */}
            <div className="mb-8">
              <Countdown targetDate={startDate} endDate={endDate} tripName={tripName} />
            </div>

            {/* Primary & Secondary CTA Buttons */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <Link href="/travel-notes" className="primary-cta-button">
                Share Your Travel Plan
              </Link>
              <Link href="/stay" className="secondary-cta-button">
                View Stay Info
              </Link>
            </div>
          </div>
        </div>
        <HeroImageEditor />
      </section>

      {/* Planning Cards */}
      <section className="container animate-fade-in">
        <div className="text-center mb-12">
          <h2
            className="text-4xl font-bold mb-4"
            style={{ color: "var(--text-primary)" }}
          >
            Plan Our Perfect{" "}
            <span className="text-gradient">Trip</span>
          </h2>
          <p
            className="text-lg max-w-2xl mx-auto"
            style={{ color: "var(--text-secondary)" }}
          >
            Everything you need to make the most of your {destination} adventure
          </p>
        </div>

        <PlanningCards destination={destination} />
      </section>

      {/* Location Map Section */}
      {firstAddress && (
        <div className="container text-center mb-16">
          <h3
            className="font-display text-3xl font-semibold mb-4"
            style={{ color: "var(--text-primary)" }}
          >
            Our <span className="text-gradient">Location</span>
          </h3>
          <p
            className="text-lg max-w-2xl mx-auto mb-8"
            style={{ color: "var(--text-muted)" }}
          >
            Check out where we&apos;re staying in {destination}.
          </p>

          <GoogleMapsWidget address={firstAddress} height="300px" />
        </div>
      )}
    </div>
  );
}
