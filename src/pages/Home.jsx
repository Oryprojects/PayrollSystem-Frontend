import Navbar from "@/components/navbar";
import HeroSection from "@/components/hero-section";
import AboutSection from "@/components/about-section";
import StrengthsSection from "@/components/strengths-section";
import WhySection from "@/components/why-section";
import ChooseSection from "@/components/choose-section";
import JourneySection from "@/components/journey-section";
import RelatedServices from "@/components/related-services";
import FAQSection from "@/components/faq-section";
import CTASection from "@/components/cta-section";
import Footer from "@/components/footer";

export default function Home() {
    return (
        <div className="min-h-screen bg-white">
            <Navbar />
            <HeroSection />
            <AboutSection />
            <StrengthsSection />
            <WhySection />
            <ChooseSection />
            <JourneySection />
            <RelatedServices />
            <FAQSection />
            <CTASection />
            <Footer />
        </div>
    );
}
