import { Link, useParams } from "react-router-dom";
import { isApiError, messageFor } from "@/lib/api/errors";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { formatTimestamp } from "@/shared/utils/formatTimestamp";
import { SeverityBadge } from "@/pages/Events/components/SeverityBadge";
import { useEvent } from "@/pages/Events/hooks/useEvent";
import styles from "./EventDetailPage.module.css";

/** The text for a 404. Fixed, so a missing event and another user's event look the same (D-5). */
export const EVENT_NOT_FOUND = "Event not found";

function tagLink(tag: string): string {
  return `/events?${new URLSearchParams({ tag }).toString()}`;
}

/** One event on its own route, /events/:id (K30). */
export default function EventDetailPage() {
  const { id = "" } = useParams();
  const event = useEvent(id);

  if (event.isPending) {
    return <LoadingState />;
  }
  if (event.isError) {
    if (isApiError(event.error, 404)) {
      return <ErrorState message={EVENT_NOT_FOUND} />;
    }
    return <ErrorState message={messageFor(event.error)} onRetry={() => void event.refetch()} />;
  }

  const data = event.data;
  return (
    <article className={styles.detail}>
      <h1 className={styles.title}>{data.title}</h1>
      <dl className={styles.fields}>
        <dt>Severity</dt>
        <dd>
          <SeverityBadge severity={data.severity} />
        </dd>
        <dt>Description</dt>
        {/* Plain text only: event text often quotes attacker content (D-18) */}
        <dd className={styles.description}>{data.description}</dd>
        <dt>Asset</dt>
        <dd>
          {data.assetHostname} ({data.assetIp})
        </dd>
        <dt>Source IP</dt>
        <dd>{data.sourceIp}</dd>
        <dt>Tags</dt>
        <dd className={styles.tags}>
          {data.tags.map((tag) => (
            <Link key={tag} to={tagLink(tag)}>
              {tag}
            </Link>
          ))}
        </dd>
        <dt>Timestamp</dt>
        <dd>{formatTimestamp(data.timestamp)}</dd>
      </dl>
      <h2 className={styles.rawTitle}>Raw Event Data</h2>
      <pre className={styles.raw}>{JSON.stringify(data, null, 2)}</pre>
    </article>
  );
}
