import type { Lodging } from '@/lib/config';
import FormattedText from './FormattedText';

export default function LodgingReservationDetails({ lodging }: { lodging: Lodging }) {
  const fields = [
    ['Reservation number', lodging.reservationNumber],
    ['Registered guest', lodging.registeredGuest],
    ['Accommodation', lodging.roomType],
    ['Maximum guests', lodging.maximumCapacity],
  ];
  return <div className="space-y-4">
    {fields.some(([, value]) => value) && <dl className="grid sm:grid-cols-2 gap-4 text-sm">
      {fields.map(([label, value]) => value ? <div key={label}><dt className="font-semibold">{label}</dt><dd className="break-words">{value}</dd></div> : null)}
    </dl>}
    {lodging.guestNames && <div><h3 className="font-semibold mb-2">Guests</h3><FormattedText text={lodging.guestNames} /></div>}
  </div>;
}
