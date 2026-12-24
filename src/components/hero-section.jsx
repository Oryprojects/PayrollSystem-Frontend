import { motion } from "framer-motion";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import HeroStory from "@/components/hero-story";

const STAT_CHIPS = ["PF", "ESI", "PT", "TDS"];

const HERO_STATS = [
    { value: "100+", label: "Employees paid monthly" },
    { value: "8", label: "Governed workflow states" },
    { value: "3", label: "Artefacts every run" },
    { value: "100%", label: "Transitions audit-logged" },
];

export default function HeroSection() {
    const containerVariants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: { staggerChildren: 0.1, delayChildren: 0.15 },
        },
    };
    const itemVariants = {
        hidden: { y: 20, opacity: 0 },
        visible: { y: 0, opacity: 1, transition: { type: "spring", stiffness: 100, damping: 14 } },
    };

    return (
        <div id="home" className="relative overflow-hidden bg-sidebar pt-16">
            {/* Navy backdrop with subtle brand glows */}
            <div className="absolute inset-0 z-0 pointer-events-none">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(27,111,194,0.35),transparent_55%)]" />
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,rgba(245,166,35,0.12),transparent_50%)]" />
                <div className="absolute inset-0 opacity-[0.06] bg-[linear-gradient(rgba(255,255,255,0.4)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.4)_1px,transparent_1px)] bg-[size:56px_56px]" />
            </div>

            <div className="container relative z-10 mx-auto px-6 lg:px-8 max-w-7xl pt-16 pb-14 lg:pt-24 lg:pb-20">
                <div className="grid lg:grid-cols-2 gap-14 items-center">
                    {/* Left: content */}
                    <motion.div
                        variants={containerVariants}
                        initial="hidden"
                        animate="visible"
                        className="flex flex-col gap-7 max-w-2xl"
                    >
                        <motion.div variants={itemVariants}>
                            <span className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-white/80 border border-white/15 bg-white/5 rounded-full backdrop-blur-sm">
                                <ShieldCheck className="w-3.5 h-3.5 text-brand-amber" />
                                Ory Folks Payroll System
                            </span>
                        </motion.div>

                        <motion.h1
                            variants={itemVariants}
                            className="text-4xl sm:text-5xl lg:text-6xl font-bold font-display leading-[1.08] tracking-tight text-white"
                        >
                            Built for Indian standards.
                            <br />
                            Delivered with{" "}
                            <span className="text-brand-amber">zero errors.</span>
                        </motion.h1>

                        <motion.p
                            variants={itemVariants}
                            className="text-lg text-white/70 leading-relaxed max-w-lg"
                        >
                            OFPS runs the whole payroll month — attendance sync to bank file —
                            through one governed, approval-gated workflow. PF, ESI, PT and
                            regime-aware TDS computed right, every cycle.
                        </motion.p>

                        <motion.div variants={itemVariants} className="flex flex-col sm:flex-row gap-4 pt-1">
                            <Link to="/book-demo">
                                <Button
                                    size="lg"
                                    className="h-13 px-8 text-base bg-brand-amber text-sidebar font-bold hover:bg-brand-amber-deep transition-all rounded-xl group w-full sm:w-auto shadow-amber"
                                >
                                    Book a Demonstration
                                    <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                </Button>
                            </Link>
                            <Link to="/auth">
                                <Button
                                    size="lg"
                                    variant="outline"
                                    className="h-13 px-8 text-base border-white/20 bg-white/5 hover:bg-white/10 hover:border-white/35 text-white rounded-xl w-full sm:w-auto"
                                >
                                    Login
                                </Button>
                            </Link>
                        </motion.div>

                        {/* Statutory chips — mirrors the reference's location chips */}
                        <motion.div variants={itemVariants} className="flex flex-wrap gap-3 pt-2">
                            {STAT_CHIPS.map((chip) => (
                                <span
                                    key={chip}
                                    className="px-4 py-1.5 rounded-full text-sm font-semibold text-white/85 border border-white/15 bg-white/5"
                                >
                                    {chip}
                                </span>
                            ))}
                            <span className="px-4 py-1.5 rounded-full text-sm text-white/60">
                                Statutory-ready, FY 2025–26
                            </span>
                        </motion.div>
                    </motion.div>

                    {/* Right: the pay-month story animation */}
                    <motion.div
                        initial={{ opacity: 0, y: 24, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ duration: 0.8, type: "spring", bounce: 0.25, delay: 0.3 }}
                        className="relative hidden md:flex justify-center lg:justify-end"
                    >
                        <HeroStory />
                    </motion.div>
                </div>

                {/* Stats strip — replaces the reference's partner logo strip */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.6, duration: 0.5 }}
                    className="mt-16 grid grid-cols-2 lg:grid-cols-4 gap-px rounded-2xl overflow-hidden border border-white/10 bg-white/10"
                >
                    {HERO_STATS.map((stat) => (
                        <div key={stat.label} className="bg-sidebar/80 backdrop-blur px-6 py-5 text-center">
                            <p className="text-2xl font-bold font-display text-white">{stat.value}</p>
                            <p className="text-xs text-white/60 mt-1">{stat.label}</p>
                        </div>
                    ))}
                </motion.div>
            </div>
        </div>
    );
}
