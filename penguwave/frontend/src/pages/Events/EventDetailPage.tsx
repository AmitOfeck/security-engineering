import { Link, useParams } from "react-router-dom";
import { QueryBoundary } from "@/shared/components/query-boundary";
import { formatTimestamp } from "@/shared/utils/formatTimestamp";
import { SeverityBadge } from "@/pages/Events/components/SeverityBadge";
import { useEvent } from "@/pages/Events/hooks/useEvent";
import styles from "./EventDetailPage.module.css";

/** The text for a 404. Fixed, so a missing event and another user's event look the same (D-5). */
export const EVENT_NOT_FOUND = "Event not found";

const tagLink = (tag: string): string => `/events?${new URLSearchParams({ tag }).toString()}`;

/** One event on its own route, /events/:id (K30). */
const EventDetailPage = () => {
  const { id = "" } = useParams();
  const event = useEvent(id);

  return (
    <QueryBoundary query={event} notFoundMessage={EVENT_NOT_FOUND}>
      {(data) => (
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
      )}
    </QueryBoundary>
  );
};

export default EventDetailPage;
