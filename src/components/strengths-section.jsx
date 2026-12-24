import { motion } from "framer-motion";
import { Landmark, Plug, FileCheck2 } from "lucide-react";

const STRENGTHS = [
    {
        icon: Landmark,
        title: "Indian Statutory Standards",
        desc: "PF caps, AP professional-tax slabs and Section 192 TDS — old and new regime — encoded once, applied every run.",
        accent: "bg-danger-light text-danger",
    },
    {
        icon: Plug,
        title: "HRMS-Connected",
        desc: "Attendance flows in from our HRMS for the 21st–20th window automatically, with a manual Excel upload as fallback.",
        accent: "bg-primary-light text-brand-blue",
    },
    {
        icon: FileCheck2,
        title: "Approval-First",
        desc: "HR previews, department managers approve, then the run locks — immutable, audited, and correction-safe via arrears.",
        accent: "bg-warning-light text-brand-amber-deep",
    },
];

export default function StrengthsSection() {
    return (
        <section className="py-24 bg-surface-page relative overflow-hidden">
            <div className="container mx-auto px-6 max-w-6xl">
                <div className="text-center mb-16">
                    <h2 className="text-3xl md:text-5xl font-bold font-display tracking-tight text-ink">
                        Built on strengths
                    </h2>
                </div>

                <div className="relative grid md:grid-cols-3 gap-12 md:gap-8">
                    {/* Dotted connector, like the reference */}
                    <div
                        aria-hidden
                        className="hidden md:block absolute top-10 left-[16%] right-[16%] border-t-2 border-dashed border-primary-border"
                    />
                    {STRENGTHS.map((s, i) => (
                        <motion.div
                            key={s.title}
                            initial={{ opacity: 0, y: 24 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.5, delay: i * 0.12 }}
                            className="relative flex flex-col items-center text-center"
                        >
                            <div
                                className={`relative z-10 h-20 w-20 rounded-full ${s.accent} flex items-center justify-center ring-8 ring-surface-page shadow-card`}
                            >
                                <s.icon className="w-8 h-8" />
                            </div>
                            <h3 className="mt-6 text-xl font-bold font-display text-ink">{s.title}</h3>
                            <p className="mt-3 text-sm text-ink-muted leading-relaxed max-w-xs">{s.desc}</p>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
}
