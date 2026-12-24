import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ArrowRight, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";

export default function CTASection() {
    return (
        <section className="py-24 bg-surface-page relative overflow-hidden">
            <div className="container mx-auto px-6 relative z-10 max-w-6xl">
                <motion.div
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.5 }}
                    className="relative rounded-[2rem] bg-sidebar overflow-hidden px-8 py-16 md:px-20 md:py-20 text-center shadow-2xl"
                >
                    {/* Brand glows */}
                    <div className="absolute inset-0 pointer-events-none">
                        <div className="absolute -top-32 -right-24 w-96 h-96 bg-brand-blue/30 rounded-full blur-[110px]" />
                        <div className="absolute -bottom-32 -left-24 w-96 h-96 bg-brand-amber/15 rounded-full blur-[110px]" />
                    </div>

                    <div className="relative z-10">
                        <h2 className="text-3xl md:text-5xl font-bold font-display text-white tracking-tight leading-tight">
                            Let&rsquo;s talk about
                            <br />
                            <span className="text-brand-amber italic">your payroll.</span>
                        </h2>
                        <p className="text-lg text-white/70 mt-6 mb-10 max-w-2xl mx-auto leading-relaxed">
                            Whether it&rsquo;s a statutory question or a full walkthrough of the run
                            workflow, the OFPS team is one message away.
                        </p>

                        <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
                            <Link to="/support">
                                <Button
                                    size="lg"
                                    variant="outline"
                                    className="h-13 px-8 text-base rounded-xl border-white/25 text-white bg-white/5 hover:bg-white/10 hover:border-white/40 w-full sm:w-auto"
                                >
                                    <MessageCircle className="mr-2 h-5 w-5" />
                                    Chat with us
                                </Button>
                            </Link>
                            <Link to="/book-demo">
                                <Button
                                    size="lg"
                                    className="h-13 px-8 text-base rounded-xl bg-brand-amber text-sidebar font-bold hover:bg-brand-amber-deep shadow-amber w-full sm:w-auto"
                                >
                                    Book a consultation
                                    <ArrowRight className="ml-2 h-5 w-5" />
                                </Button>
                            </Link>
                        </div>
                    </div>

                    {/* Decorative rings, echoing the reference */}
                    <div className="absolute -left-16 -bottom-16 w-56 h-56 border border-white/10 rounded-full" />
                    <div className="absolute -left-16 -bottom-16 w-72 h-72 border border-white/5 rounded-full" />
                    <div className="absolute -right-16 -top-16 w-56 h-56 border border-white/10 rounded-full" />
                </motion.div>
            </div>
        </section>
    );
}
