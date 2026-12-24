import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Menu, X, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import oryFolksMark from "../assets/oryfolks-mark.png";

export default function Navbar() {
    const [isScrolled, setIsScrolled] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    useEffect(() => {
        const handleScroll = () => setIsScrolled(window.scrollY > 20);
        window.addEventListener("scroll", handleScroll);
        return () => window.removeEventListener("scroll", handleScroll);
    }, []);

    const navLinks = [
        { name: "Home", href: "/" },
        { name: "About", href: "/#about" },
        { name: "How it works", href: "/#journey" },
        { name: "Modules", href: "/#services" },
        { name: "FAQs", href: "/#faqs" },
        { name: "Support", href: "/support" },
    ];

    // Always route through React Router's <Link>, including hash links (e.g. "/#journey"),
    // so navigation stays client-side — a plain <a> would force a full page reload and
    // the browser's native hash-scroll fires before the SPA has even rendered the target
    // section, landing back at the top instead. HashScroll (mounted in App.jsx) handles
    // the actual scroll-to-section once the route has settled — except "Home" clicked while
    // already on "/", where the pathname doesn't change and there's nowhere to navigate to;
    // that case does a real page refresh instead, per product decision.
    const renderLink = (link, className, onClick) => (
        <Link
            key={link.name}
            to={link.href}
            className={className}
            onClick={(e) => {
                if (link.href === "/" && window.location.pathname === "/") {
                    e.preventDefault();
                    window.location.reload();
                    return;
                }
                onClick?.(e);
            }}
        >
            {link.name}
        </Link>
    );

    return (
        <motion.header
            initial={{ y: -80 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.4 }}
            className={cn(
                "fixed top-0 left-0 right-0 z-50 bg-white transition-shadow duration-300",
                isScrolled ? "shadow-[0_1px_12px_rgba(11,27,51,0.08)]" : "border-b border-hairline"
            )}
        >
            <div className="container mx-auto px-6 h-16 flex items-center justify-between">
                {/* Logo */}
                <Link
                    to="/"
                    className="flex items-center gap-2.5 group"
                    onClick={(e) => {
                        if (window.location.pathname === "/") {
                            e.preventDefault();
                            window.location.reload();
                        }
                    }}
                >
                    <img
                        src={oryFolksMark}
                        alt="Ory Folks logo"
                        className="h-10 w-10 object-contain group-hover:scale-105 transition-transform"
                    />
                    <span className="leading-tight">
                        <span className="block text-lg font-bold font-display text-ink tracking-tight">
                            OFPS
                        </span>
                        <span className="block text-[10px] uppercase tracking-[0.18em] text-ink-muted -mt-0.5">
                            Ory Folks Payroll
                        </span>
                    </span>
                </Link>

                {/* Desktop nav */}
                <nav className="hidden lg:flex items-center gap-7">
                    {navLinks.map((link) =>
                        renderLink(
                            link,
                            "text-sm font-medium text-ink-muted hover:text-brand-blue transition-colors relative group"
                        )
                    )}
                </nav>

                {/* Desktop actions */}
                <div className="hidden lg:flex items-center gap-3">
                    <Link to="/auth">
                        <Button
                            variant="outline"
                            className="border-hairline text-ink hover:border-brand-blue hover:text-brand-blue bg-white"
                        >
                            Login
                        </Button>
                    </Link>
                    <Link to="/book-demo">
                        <Button className="bg-sidebar hover:bg-sidebar-hover text-white font-semibold shadow-primary">
                            Book a Demo
                        </Button>
                    </Link>
                </div>

                {/* Mobile toggle */}
                <button
                    className="lg:hidden p-2 text-ink"
                    aria-label="Toggle menu"
                    onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                >
                    {mobileMenuOpen ? <X /> : <Menu />}
                </button>
            </div>

            {/* Mobile menu */}
            <AnimatePresence>
                {mobileMenuOpen && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="lg:hidden bg-white border-b border-hairline overflow-hidden"
                    >
                        <div className="container px-6 py-5 flex flex-col gap-1">
                            {navLinks.map((link) =>
                                renderLink(
                                    link,
                                    "flex items-center justify-between text-base font-medium text-ink py-2.5 border-b border-hairline/60",
                                    () => setMobileMenuOpen(false)
                                )
                            )}
                            <div className="grid grid-cols-2 gap-3 mt-4">
                                <Link to="/auth" onClick={() => setMobileMenuOpen(false)}>
                                    <Button variant="outline" className="w-full border-hairline text-ink">
                                        Login
                                    </Button>
                                </Link>
                                <Link to="/book-demo" onClick={() => setMobileMenuOpen(false)}>
                                    <Button className="w-full bg-sidebar hover:bg-sidebar-hover text-white font-semibold">
                                        Book a Demo
                                        <ChevronRight className="w-4 h-4 ml-1" />
                                    </Button>
                                </Link>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.header>
    );
}
