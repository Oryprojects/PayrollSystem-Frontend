import { motion } from "framer-motion";
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@/components/ui/accordion";

const faqs = [
    {
        question: "What exactly does OFPS cover?",
        answer:
            "The full monthly payroll lifecycle: attendance sync from our HRMS for the 21st-to-20th cycle, salary computation from Annual CTC, Indian statutory deductions (PF, ESI, PT, TDS), HR preview and department-manager approval, then payslips, the bank file and statutory reports.",
    },
    {
        question: "How are statutory deductions handled?",
        answer:
            "PF is 12% of Basic capped at ₹1,800. Professional tax follows the Andhra Pradesh slabs. TDS follows Section 192 for both old and new regimes — standard deduction, 87A rebate and cess included — based on each employee's chosen regime. Slabs are verified every financial year.",
    },
    {
        question: "Can a payroll run be edited after it's approved?",
        answer:
            "No. Once approved and paid, a run is locked and immutable — that's deliberate. Any correction flows into the next cycle as an arrear line, so the audit trail always matches what was actually paid.",
    },
    {
        question: "What happens if the HRMS is unreachable?",
        answer:
            "Payroll never blocks on the HRMS. HR can upload the attendance sheet as an Excel fallback and the cycle continues exactly the same way — review, compute, approve, pay.",
    },
    {
        question: "Who can see what?",
        answer:
            "Access is role-based and enforced on the server. Admin runs payroll and settings, HR manages attendance and employees, managers approve their own department's payroll, and employees see only their own payslips, attendance and declarations.",
    },
];

export default function FAQSection() {
    return (
        <section id="faqs" className="py-24 bg-white relative overflow-hidden scroll-mt-16">
            <div className="container mx-auto px-6 relative z-10 max-w-7xl">
                <div className="text-center max-w-2xl mx-auto mb-14">
                    <motion.p
                        initial={{ opacity: 0, y: 16 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-blue mb-3"
                    >
                        FAQs
                    </motion.p>
                    <motion.h2
                        initial={{ opacity: 0, y: 16 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="text-3xl md:text-5xl font-bold font-display tracking-tight text-ink"
                    >
                        Frequently asked <span className="text-brand-blue">questions</span>
                    </motion.h2>
                    <motion.p
                        initial={{ opacity: 0, y: 16 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.1 }}
                        className="text-lg text-ink-muted mt-4"
                    >
                        Straight answers about how OFPS runs payroll.
                    </motion.p>
                </div>

                <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.15 }}
                    className="max-w-3xl mx-auto bg-surface-page rounded-2xl border border-hairline p-6 md:p-10 shadow-card"
                >
                    <Accordion type="single" collapsible className="w-full">
                        {faqs.map((faq, index) => (
                            <AccordionItem key={index} value={`item-${index}`} className="border-hairline">
                                <AccordionTrigger className="text-ink hover:text-brand-blue text-left text-base md:text-lg font-semibold py-4">
                                    {faq.question}
                                </AccordionTrigger>
                                <AccordionContent className="text-ink-muted text-base leading-relaxed pb-4">
                                    {faq.answer}
                                </AccordionContent>
                            </AccordionItem>
                        ))}
                    </Accordion>
                </motion.div>
            </div>
        </section>
    );
}
