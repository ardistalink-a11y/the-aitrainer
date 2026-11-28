'use client';

import { useState } from 'react';

const FAQS = [
  {
    q: 'What is EvaloraHub?',
    a: 'EvaloraHub (Learn · Explore · Grow) is a free, independent global directory that gathers open AI evaluation, RLHF, data annotation, coding, and subject-matter expert roles across 16+ major platforms into one minimalist hub.',
  },
  {
    q: 'How often are projects refreshed?',
    a: 'Automated scrapers run daily to add newly opened roles, update pay rates and country eligibility, run AI disambiguation on ambiguous locations, and mark expired roles as closed.',
  },
  {
    q: 'Do I apply on EvaloraHub or the original platform?',
    a: 'Always directly on the original platform. Clicking any role opens the official listing on Mercor, Outlier, Alignerr, micro1, Welo, Lilt, OneForma, Meridial, SME Careers, etc. EvaloraHub never collects resumes or charges fees.',
  },
  {
    q: 'How does the Country vs Worldwide filter work?',
    a: 'When you choose a specific country (such as United States, India, Germany, or Indonesia), EvaloraHub defaults to strict country matching so your list stays relevant without unrelated Worldwide language roles. Click "+ Include worldwide" anytime to include global roles too.',
  },
  {
    q: 'How do daily and weekly email alerts work?',
    a: 'Sign in with Google or email, pick Daily or Weekly in the "Get new roles by email" card, and optionally set your country, role, or platform filters. Whenever matching new roles appear, we email you one crisp digest.',
  },
  {
    q: 'How is my application status ("Applied" / "In process") stored?',
    a: 'Before signing in, marks are saved locally in your browser. After signing in with Google or email, your existing local marks merge automatically into your account and stay synced across all your devices.',
  },
  {
    q: 'Why do some roles not display a pay rate?',
    a: 'We only show pay rates published openly on the source platform. Some platforms share rates after screening or adjust hourly rates dynamically by country of residence.',
  },
  {
    q: 'How can I avoid scams in AI training work?',
    a: 'Legitimate AI training platforms never ask for upfront fees, gift cards, or bank logins. Always double-check the domain of the apply link before sharing personal or tax details.',
  },
  {
    q: 'Can I share a filtered view with friends or a community?',
    a: 'Yes — every active filter, sort order, and tab syncs directly to the page URL. Copy the address bar to share that exact filtered list.',
  },
];

export default function FaqTab({ onGoProjects }) {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section className="tab-section faq-wrap" aria-label="Frequently asked questions">
      <div className="section-bar">
        <div>
          <p className="eyebrow">HELP CENTER</p>
          <h2 className="section-title">Frequently Asked Questions</h2>
          <p className="section-sub">
            How EvaloraHub works, how we keep country filters accurate, and how daily/weekly alerts run.
          </p>
        </div>
        {onGoProjects ? (
          <button type="button" className="btn btn-sm" onClick={onGoProjects}>
            Browse roles →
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
