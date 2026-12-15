import { Code } from '@mozabes/ygg-ui';

/** Text with `names` in backticks set as code. */
export const Note = ({ children }: { children: string }) => <>{children.split('`').map((part, i) => (i % 2 ? <Code key={i}>{part}</Code> : part))}</>;
