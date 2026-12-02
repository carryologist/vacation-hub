import { requirePageAuth } from '@/lib/page-auth';
import PhotosPageClient from './PhotosPageClient';
import { getConfig } from '@/lib/config';

export default async function PhotosPage() {
  await requirePageAuth();
  const config = await getConfig();
  const tripName = config?.tripName ?? 'Our Trip';

  return <PhotosPageClient tripName={tripName} />;
}
