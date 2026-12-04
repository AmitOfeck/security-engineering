import { Link } from "react-router-dom";
import { PageHeader } from "@/shared/components/page-header";
import styles from "./NotFound.module.css";

const NotFound = () => {
  return (
    <div className={styles.page}>
      <pre className={styles.art}>
{`
       .--.
      |o_o |
      |:_/ |
     //   \\ \\
    (|     | )
   /'\\_   _/\`\\
   \\___)=(___/
`}
      </pre>
      <PageHeader className={styles.code} title="404" size="display" />
      <p className={styles.lead}>
        This penguin got lost at sea 🐧
      </p>
      <p className={styles.hint}>
        The page you're looking for doesn't exist or has been moved.
      </p>
      <Link to="/events" className={styles.link}>
        ← Back to shore
      </Link>
    </div>
  );
};

export default NotFound;
