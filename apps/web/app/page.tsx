import type { Metadata } from "next";
import Image from "next/image";
import { Jost } from "next/font/google";
import { siteConfig } from "../lib/site-config";
import commewijnePort from "../public/landing/commewijne-port-facility.png";
import heroResidence from "../public/landing/hero-residence.jpg";
import kwattawegResidence from "../public/landing/kwattaweg-residence.png";
import newmontRecreation from "../public/landing/newmont-recreation-centre.jpg";
import residenceLalta from "../public/landing/residence-lalta.jpg";
import residentialStructural from "../public/landing/residential-structural-design.jpg";
import samaraApartment from "../public/landing/samara-apartment-complex.jpg";
import structuralAnalysis from "../public/landing/structural-analysis.jpg";
import { LandingNavigation } from "./landing-navigation";
import { LandingMotion } from "./landing-motion";
import "./landing.css";

const jost = Jost({
  variable: "--font-jost",
  subsets: ["latin"],
  weight: ["200", "300", "400", "500", "600"],
});

export const metadata: Metadata = {
  title: { absolute: siteConfig.title },
  description: siteConfig.description,
  alternates: { canonical: "/" },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_SR",
    alternateLocale: ["nl_SR"],
    siteName: siteConfig.name,
    url: "/",
    title: siteConfig.title,
    description: siteConfig.description,
    images: [{
      url: "/landing/hero-residence.jpg",
      width: 2560,
      height: 1440,
      alt: "Architectural design and engineering by CODECO N.V. in Suriname",
    }],
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.title,
    description: siteConfig.description,
    images: ["/landing/hero-residence.jpg"],
  },
};

const localBusinessJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": ["ProfessionalService", "Organization"],
      "@id": `${siteConfig.url}/#organization`,
      name: siteConfig.name,
      legalName: siteConfig.legalName,
      url: `${siteConfig.url}/`,
      logo: `${siteConfig.url}/codeco-logo.png`,
      image: `${siteConfig.url}/landing/hero-residence.jpg`,
      description: siteConfig.description,
      foundingDate: "2015",
      email: siteConfig.email,
      telephone: siteConfig.telephone,
      address: {
        "@type": "PostalAddress",
        ...siteConfig.address,
      },
      areaServed: {
        "@type": "Country",
        name: "Suriname",
      },
      knowsAbout: [
        "Architecture",
        "Civil engineering",
        "Structural engineering",
        "Building consultancy",
        "Project management",
        "Construction supervision",
      ],
      sameAs: [siteConfig.facebook],
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "Engineering and construction services",
        itemListElement: [
          "Architectural design",
          "Civil and structural engineering",
          "Project management and construction supervision",
          "Tendering and contracting support",
          "Technical consulting",
        ].map((name) => ({
          "@type": "Offer",
          itemOffered: { "@type": "Service", name },
        })),
      },
    },
    {
      "@type": "WebSite",
      "@id": `${siteConfig.url}/#website`,
      url: `${siteConfig.url}/`,
      name: siteConfig.name,
      inLanguage: "en-SR",
      publisher: { "@id": `${siteConfig.url}/#organization` },
    },
  ],
};

const projects = [
  {
    number: "newmont",
    title: "Newmont Recreation Centre",
    category: "Building construction",
    image: newmontRecreation,
    className: "studio-project-wide",
  },
  {
    number: "samara",
    title: "Samara Apartment Complex",
    category: "Building construction",
    image: samaraApartment,
    className: "",
  },
  {
    number: "kwattaweg",
    title: "Kwattaweg Residence",
    category: "Structural design",
    image: kwattawegResidence,
    className: "studio-project-technical",
  },
  {
    number: "commewijne",
    title: "Commewijne Port Facility",
    category: "Infrastructure engineering",
    image: commewijnePort,
    className: "studio-project-wide studio-project-drawing",
  },
  {
    number: "lalta",
    title: "Residence Building Lalta",
    category: "Building design",
    image: residenceLalta,
    className: "",
  },
  {
    number: "residential",
    title: "Residential Structural Design",
    category: "Structural engineering",
    image: residentialStructural,
    className: "studio-project-technical",
  },
];

const services = [
  {
    title: "Engineering",
    description:
      "Architectural designs, structural analysis, foundations and construction budgets. Also infrastructure: roads, drainage, bridges and hydraulic works.",
  },
  {
    title: "Contracting",
    description:
      "Tender guidance, technical and financial assessment of bids, and contract formats for clients and contractors.",
  },
  {
    title: "Project management",
    description:
      "Permanent supervision on site, quality checks made for the project, control of budget and deadlines, and daily and weekly reports.",
  },
  {
    title: "Consulting",
    description:
      "Independent advice on design, engineering and construction, including budget reviews, tender assessments and checks of existing building plans.",
  },
];

const clients = [
  "Architect.sr",
  "IDB",
  "Newmont",
  "SOL Suriname",
  "VCB Bank",
  "Cirkel Group",
  "Rudisa",
  "Protrade International",
  "Superior Tanks & Piping",
  "North Metal Working",
];

export default function Home() {
  return (
    <main className={`studio ${jost.variable}`} id="top">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(localBusinessJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <a className="studio-skip-link" href="#main-content">Skip to content</a>
      <LandingNavigation />
      <LandingMotion />

      <div id="main-content">
        <header className="studio-hero" aria-labelledby="hero-title">
          <div className="studio-hero-media" aria-hidden="true">
            <Image
              className="studio-hero-frame studio-hero-frame-one"
              src={heroResidence}
              alt=""
              fill
              priority
              placeholder="blur"
              quality={82}
              sizes="100vw"
            />
          </div>
          <div className="studio-hero-scrim" />

          <div className="studio-wrap studio-hero-content">
            <h1 id="hero-title">Design and engineering for Suriname.</h1>
            <p className="studio-hero-copy">
              CODECO N.V. is an architecture and engineering company in Paramaribo. We design buildings, calculate structures and supervise construction.
            </p>
            <div className="studio-actions">
              <a className="studio-btn studio-btn-light" href="#work">View selected work <i className="studio-icon-arrow" aria-hidden="true" /></a>
              <a className="studio-btn studio-btn-ghost" href="mailto:info@codeconv.com">Start a project</a>
            </div>
          </div>

          <aside className="studio-hero-facts" aria-label="CODECO company facts">
            <span>Based in</span><strong>Paramaribo, Suriname</strong>
            <span>Established</span><strong>2015</strong>
          </aside>
        </header>

        <section className="studio-section studio-work" id="work" aria-labelledby="work-title">
          <div className="studio-wrap">
            <div className="studio-section-head">
              <h2 id="work-title">Selected work</h2>
              <p>Buildings, structural designs and infrastructure by CODECO in Suriname.</p>
            </div>

            <div className="studio-project-grid">
              {projects.map((project) => (
                <article className={`studio-project ${project.className}`} key={project.number}>
                  <div className="studio-project-image">
                    <Image
                      src={project.image}
                      alt={project.title}
                      fill
                      placeholder="blur"
                      quality={78}
                      sizes={project.className.includes("wide") ? "100vw" : "(max-width: 760px) 86vw, 50vw"}
                    />
                  </div>
                  <div className="studio-project-copy">
                    <h3>{project.title}</h3>
                    <p>{project.category}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="studio-section studio-story" id="about" aria-labelledby="about-title">
          <div className="studio-wrap">
            <div className="studio-story-grid">
              <figure className="studio-story-image">
                <Image
                  src={structuralAnalysis}
                  alt="Computer model of a building frame, coloured by how far each part moves under load"
                  placeholder="blur"
                  quality={78}
                  sizes="(max-width: 860px) 100vw, 54vw"
                />
                <figcaption>Structural analysis: calculated displacement of a building frame.</figcaption>
              </figure>
              <div className="studio-story-copy">
                <h2 id="about-title">About CODECO</h2>
                <p>
                  CODECO was established in 2015 and specialises in building design, civil and structural engineering and related services. Our engineers fit each solution to the client’s needs, budget and schedule.
                </p>
                <p>
                  Our work ranges from homes to warehouses, docks and filling sheds for multinational companies.
                </p>
                <a className="studio-text-link" href="#services">See our services <i className="studio-icon-arrow studio-icon-arrow-down" aria-hidden="true" /></a>
              </div>
            </div>

          </div>
        </section>

        <section className="studio-section studio-services" id="services" aria-labelledby="services-title">
          <div className="studio-wrap">
            <div className="studio-section-head">
              <h2 id="services-title">Services</h2>
              <p>From the first design to supervision on site.</p>
            </div>

            <div className="studio-service-list">
              {services.map((service) => (
                <article className="studio-service" key={service.title}>
                  <h3>{service.title}</h3>
                  <p>{service.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="studio-clients" id="clients" aria-labelledby="clients-title">
          <div className="studio-wrap"><h2 id="clients-title">Clients</h2></div>
          <div className="studio-wrap studio-client-list">
            {clients.map((client) => <span key={client}>{client}</span>)}
          </div>
        </section>

        <section className="studio-contact" id="contact" aria-labelledby="contact-title">
          <div className="studio-wrap studio-contact-grid">
            <div>
              <h2 id="contact-title">Discuss your project with us</h2>
              <address>Kwattaweg 717E, Paramaribo</address>
            </div>
            <div className="studio-contact-actions">
              <a href="mailto:info@codeconv.com">info@codeconv.com <i className="studio-icon-arrow studio-icon-arrow-up" aria-hidden="true" /></a>
              <a href="tel:+5978554345">+597 855-4345 <i className="studio-icon-arrow studio-icon-arrow-up" aria-hidden="true" /></a>
            </div>
          </div>
        </section>
      </div>

      <footer className="studio-footer">
        <div className="studio-wrap">
          <div className="studio-footer-top">
            <div className="studio-footer-brand">
              <Image src="/codeco-logo.png" alt="CODECO Construction Designers & Consultants N.V." width={2651} height={1248} />
              <p>Architecture, civil and structural engineering in Suriname.</p>
            </div>
            <div className="studio-footer-column">
              <p>Office</p>
              <address>Kwattaweg 717E<br />Paramaribo, Suriname</address>
              <a href="tel:+5978554345">+597 855-4345</a>
              <a href="mailto:info@codeconv.com">info@codeconv.com</a>
            </div>
            <div className="studio-footer-column">
              <p>Expertise</p>
              <a href="#services">Engineering</a>
              <a href="#services">Contracting</a>
              <a href="#services">Project management</a>
              <a href="#services">Consulting</a>
            </div>
            <div className="studio-footer-column">
              <p>Company</p>
              <a href="#about">About CODECO</a>
              <a href="#work">Selected work</a>
              <a href="#contact">Contact</a>
              <a href="https://www.facebook.com/codeconv/" target="_blank" rel="noreferrer">Facebook <i className="studio-icon-arrow studio-icon-arrow-up" aria-hidden="true" /></a>
            </div>
          </div>
          <div className="studio-footer-bottom">
            <p>© {new Date().getFullYear()} CODECO Construction Designers & Consultants N.V.</p>
          </div>
        </div>
      </footer>
    </main>
  );
}
