import { useParams } from "react-router-dom";
import { QueryBoundary } from "@/shared/components/query-boundary";
import { DetailList } from "@/shared/components/detail-list";
import { PageHeader } from "@/shared/components/page-header";
import { eventFields } from "@/pages/Events/components/eventFields";
import { useEvent } from "@/pages/Events/hooks/useEvent";
import styles from "./EventDetailPage.module.css";

/** The text for a 404. Fixed, so a missing event and another user's event look the same (D-5). */
export const EVENT_NOT_FOUND = "Event not found";

/** One event on its own route, /events/:id (K30). */
const EventDetailPage = () => {
  const { id = "" } = useParams();
  const event = useEvent(id);

  return (
    <QueryBoundary query={event} notFoundMessage={EVENT_NOT_FOUND}>
      {(data) => (
        <article className={styles.detail}>
          <PageHeader title={data.title} size="sm" />
          <DetailList fields={eventFields} item={data} />
          <h2 className={styles.rawTitle}>Raw Event Data</h2>
          <pre className={styles.raw}>{JSON.stringify(data, null, 2)}</pre>
        </article>
      )}
    </QueryBoundary>
  );
};

export default EventDetailPage;
