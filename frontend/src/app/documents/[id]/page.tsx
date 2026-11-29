import { DocumentInspectorClient } from '@/components/inspector/document-inspector-client';
import { ApiError } from '@/lib/api-client';
import { fetchDocumentById, fetchDocumentContent } from '@/lib/documents-api';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

interface DocumentPageProps {
  params: Promise<{ id: string }>;
}

export default async function DocumentInspectorPage({ params }: DocumentPageProps) {
  const { id } = await params;

  let documentData;
  try {
    documentData = await fetchDocumentById(id);
  } catch (error) {
    if (error instanceof ApiError && (error.statusCode === 404 || error.statusCode === 400)) {
      notFound();
    }
    throw error;
  }

  let contentData = null;
  try {
    contentData = await fetchDocumentContent(id);
  } catch {
    contentData = null;
  }

  return (
    <DocumentInspectorClient
      initialDocument={documentData}
      initialContent={contentData}
    />
  );
}
