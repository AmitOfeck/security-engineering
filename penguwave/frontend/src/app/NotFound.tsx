import { Link } from "react-router-dom";
import styles from "./NotFound.module.css";

export default function NotFound() {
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
      <h1 className={styles.code}>404</h1>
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
}
