'use client';

import { useState } from 'react';

const FAQS = [
  {
    q: 'What is The AITrainer?',
    a: 'The AITrainer is a free, independent global directory that gathers open AI training, RLHF, data annotation, coding evaluation, and subject-matter expert roles across 16+ major platforms into one minimalist board.',
  },
  {
    q: 'How often are projects updated?',
    a: 'Our automated scrapers run every day to fetch newly opened projects, refresh pay rates and country eligibility, and mark expired or filled roles as closed.',
  },
  {
    q: 'Do I apply here or on the original platform?',
    a: 'Always directly on the original platform. Clicking any project card opens the official listing on that platform (such as Mercor, Outlier, Alignerr, Welo, Lilt, micro1, OneForma, Meridial, or SME Careers). We never collect resumes or charge fees.',
  },
  {
    q: 'Why does the Country filter hide Worldwide roles by default?',
    a: 'When you pick a specific country (for example United States, India, Germany, or Indonesia), we show roles that explicitly target or include that country so your results stay relevant and free from unrelated language-specific Worldwide listings. Click "+ Include worldwide" anytime to include open global roles too.',
  },
  {
    q: 'How do daily new-project email alerts work?',
    a: 'Sign in with Google or email, click Alerts in the top bar, switch the toggle on, and pick your preferred country, role, or platform. Whenever our daily scrape discovers newly added roles matching your filters, we send you one concise daily digest email — no spam.',
  },
  {
    q: 'How is my application status ("Applied" / "In process") saved?',
    a: 'Without signing in, marks are saved locally in your browser. Once you sign in with Google or email, your existing local marks merge automatically into your account and stay synced across desktop and mobile.',
  },
  {
    q: 'Why do some projects not show a pay rate?',
    a: 'We only display pay rates that the original platform publishes publicly. Some platforms share exact compensation only after onboarding or adjust rates dynamically by country of residence.',
  },
  {
    q: 'How can I stay safe and avoid scams in AI training work?',
    a: 'Legitimate AI training platforms never ask you to pay an upfront fee, buy gift cards, or share bank login credentials. Always check the domain of the apply link and verify official communications before submitting ID documents.',
  },
  {
    q: 'Can I share a filtered search link with others?',
    a: 'Yes — every active filter (search term, country, platform, role, sort order, and tab) automatically syncs to the page URL. Simply copy the address bar to share that exact view.',
  },
];

export default function FaqTab({ onGoProjects }) {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section className="tab-section faq-wrap" aria-label="Frequently asked questions">
      <div className="section-bar">
        <div>
          <h2 className="section-title">Frequently Asked Questions</h2>
          <p className="section-sub">
            Everything you need to know about how The AITrainer works, filtering by country, and setting up daily email digests.
          </p>
        </div>
        {onGoProjects ? (
          <button type="button" className="btn btn-sm" onClick={onGoProjects}>
            Browse open projects →
          </button>
        ) : null}
      </div>

      <div className="faq-list">
        {FAQS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={item.q} className={`faq-item${isOpen ? ' open' : ''}`}>
              <button
                type="button"
                className="faq-trigger"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? -1 : idx)}
              >
                <span>{item.q}</span>
                <span className="faq-plus" aria-hidden="true">
                  {isOpen ? '−' : '+'}
                </span>
              </button>
              {isOpen ? <div className="faq-answer">{item.a}</div> : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
