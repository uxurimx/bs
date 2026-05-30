// app/(app)/pos/catalog/page.tsx
import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { AICatalogForm } from '@/src/components/ai-catalog-form';

export default async function CatalogPage() {
    const { userId } = await auth();
    if (!userId) redirect('/sign-in');

    return <AICatalogForm />;
}
