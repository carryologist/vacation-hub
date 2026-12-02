import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifyAuthTokenNode } from './auth';

export async function requirePageAuth() {
  const secret = process.env.VACATION_HUB_SECRET;
  const token = (await cookies()).get('vacation-hub-auth')?.value;
  if (!secret || !token || !verifyAuthTokenNode(token, secret)) redirect('/password/');
}
