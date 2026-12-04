import { useParams } from "react-router-dom";
import { QueryBoundary } from "@/shared/components/query-boundary";
import { DetailList } from "@/shared/components/detail-list";
import { PageHeader } from "@/shared/components/page-header";
import { eventFields } from "@/pages/Events/components/eventFields";
import { useEvent } from "@/pages/Events/hooks/useEvent";
import { EVENTS_TEXT } from "@/pages/Events/constants";
import styles from "./EventDetailPage.module.css";

/** One event on its own route, /events/:id (K30). */
const EventDetailPage = () => {
  const { id = "" } = useParams();
  const event = useEvent(id);

  return (
    <QueryBoundary query={event} notFoundMessage={EVENTS_TEXT.detail.notFound}>
      {(data) => (
        <article className={styles.detail}>
          <PageHeader title={data.title} size="sm" />
          <DetailList fields={eventFields} item={data} />
          <h2 className={styles.rawTitle}>{EVENTS_TEXT.detail.raw}</h2>
          <pre className={styles.raw}>{JSON.stringify(data, null, 2)}</pre>
        </article>
      )}
    </QueryBoundary>
  );
};

export default EventDetailPage;
