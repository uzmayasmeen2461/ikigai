import { HomeServicesMarketplace } from "./HomeServicesMarketplace";

export function SimpleServicesPage() {
    return (
        <main className="gradient-page overflow-hidden">
            <section className="hero-section px-5 py-10 sm:px-6 md:px-10 md:py-16">
                <div className="hero-grid-bg" />
                <div className="relative mx-auto max-w-5xl">
                    <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.2em] text-[#7BA7F0]">
                        ORVA Home Services · Womenpreneurs
                    </p>
                    <h1 className="hero-h1 max-w-4xl text-3xl sm:text-5xl md:text-6xl">
                        Trusted Home Services,<br />
                        <span>Pre-Booked in Seconds.</span>
                    </h1>
                    <p className="hero-sub max-w-xl text-sm sm:text-base">
                        Order homemade ginger garlic paste, women&apos;s dress tailoring, home/online tuition, and cloud kitchen meals directly from verified local womenpreneurs via WhatsApp.
                    </p>
                </div>
            </section>

            {/* Womenpreneurs Home Services (Order-based · Pre-booking via WhatsApp) */}
            <HomeServicesMarketplace />
        </main>
    );
}
