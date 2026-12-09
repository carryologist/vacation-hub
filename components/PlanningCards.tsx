import Link from 'next/link';

export default function PlanningCards({ destination }: { destination: string }) {
  const cards = [
    { title: 'Weather', emoji: '🌤️', href: '/weather', action: 'Forecast', color: '#f59e0b', description: `Check the forecast for ${destination} and get packing tips.` },
    { title: 'Stay', emoji: '🌴', href: '/stay', action: 'View', color: 'var(--brand)', description: 'Find property details, resort photos, and location info.' },
    { title: 'Schedule', emoji: '📅', href: '/itinerary', action: 'Plan', color: '#0ea5e9', description: 'Plan the trip day by day with our interactive schedule.' },
    { title: 'Things to Do', emoji: '🎆', href: '/things-to-do', action: 'Explore', color: '#10b981', description: `Discover restaurants, attractions, and activities in ${destination}.` },
    { title: 'Photos', emoji: '📸', href: '/photos', action: 'Share', color: '#8b5cf6', description: 'Share and browse trip photos. Upload from any device.' },
    { title: 'Expenses', emoji: '💰', href: '/expenses', action: 'Submit', color: '#ec4899', description: 'Submit shared expenses and keep track of who paid.' },
  ];

  return <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-16">
    {cards.map(card => <div key={card.href} className="feature-tile planning-card" style={{ borderTopColor: card.color }}>
      <div className="text-3xl mb-4" aria-hidden="true">{card.emoji}</div>
      <h3 className={`text-2xl font-bold mb-3 ${card.title === 'Things to Do' ? '' : 'whitespace-nowrap'}`} style={{ color: 'var(--text-primary)' }}>{card.title}</h3>
      <p className="text-sm leading-relaxed mb-5" style={{ color: 'var(--text-secondary)' }}>{card.description}</p>
      <Link href={card.href} className="primary-cta-button-small mt-auto self-start" aria-label={`${card.action}: ${card.title}`}>
        {card.action}<span aria-hidden="true">→</span>
      </Link>
    </div>)}
  </div>;
}
