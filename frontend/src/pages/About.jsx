import LineReveal from "../components/LineReveal";
import useNearViewport from "../utils/useNearViewport";
import "./About.css";

function AboutCard({ title, children }) {
  const { ref, load, entry } = useNearViewport({ preload: false });

  return (
    <article className="about-card" ref={ref} onFocusCapture={load} data-card-entry={entry}>
      <LineReveal as="h2" direction="right">{title}</LineReveal>
      {children}
    </article>
  );
}

function About() {
  return (
    <div className="about-page">
      <main className="about-content">
        <header className="about-heading">
          <LineReveal as="p" className="site-eyebrow">MTU Freshers’ Welcome</LineReveal>
          <LineReveal as="h1">About voting</LineReveal>
          <LineReveal as="p" delay={85} direction="right">Get to know this year’s candidates and vote for the Freshers’ Welcome titles.</LineReveal>
        </header>

        <section className="about-cards" aria-label="Voting information">
          <AboutCard title="The event">
            <p>Freshers’ Welcome celebrates the confidence, talent, and university spirit of our new students.</p>
          </AboutCard>

          <AboutCard title="How to vote">
            <ol>
              <li>Sign in with Telegram.</li>
              <li>Choose a candidate for a title.</li>
              <li>Review your choice and confirm your vote.</li>
            </ol>
            <p>Each student can vote once per title.</p>
          </AboutCard>

          <AboutCard title="Contact">
            <address>
              <a href="mailto:quantivex3@gmail.com">quantivex3@gmail.com</a>
              <a href="tel:09457552640">09-457552640</a>
            </address>
          </AboutCard>
        </section>

        <footer className="about-credits">
          Developed by Quantivex Members. Mentored by Mg Zin Lin Htet.
        </footer>
      </main>
    </div>
  );
}

export default About;
