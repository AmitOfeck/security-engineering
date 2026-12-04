import { Link } from "react-router-dom";
import { PageHeader } from "@/shared/components/page-header";
import { APP_TEXT } from "@/app/constants";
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
      <PageHeader className={styles.code} title={APP_TEXT.notFound.title} size="display" />
      <p className={styles.lead}>
        {APP_TEXT.notFound.lead}
      </p>
      <p className={styles.hint}>
        {APP_TEXT.notFound.hint}
      </p>
      <Link to="/events" className={styles.link}>
        {APP_TEXT.notFound.back}
      </Link>
    </div>
  );
};

export default NotFound;
