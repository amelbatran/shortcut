'use client';

import { useRouter } from 'next/navigation';
import { PhoneSignIn } from '@/components/PhoneSignIn';

export function LoginPanel({ next }: { next: string }) {
  const router = useRouter();
  return (
    <PhoneSignIn
      onDone={() => {
        router.replace(next);
        router.refresh();
      }}
    />
  );
}
