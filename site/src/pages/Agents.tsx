import { Alert, Code, Container, Hero, Link, List, Section, Stack, Text, Textarea } from '@mozabes/ygg-ui';
import { useEffect, useRef, useState } from 'react';
import { checkSpec, mountSpec, type ChartSpec, type SpecReport } from '../../../src/spec';

const block = (language: string, code: string) => <Code block language={language} copyable wrap>{code}</Code>;

const START = JSON.stringify(
  { chart: 'BarChart', label: 'Ships built by port', data: [{ x: 'Lisbon', y: 78 }, { x: 'Ghent', y: 69 }, { x: 'Porto', y: 66 }, { x: 'Turku', y: 58 }] },
  null,
  2,
);

/** Write a chart as JSON, see what the check says and what it draws. */
function Playground() {
  const [text, setText] = useState(START);
  const [report, setReport] = useState<SpecReport | null>(null);
  const [problem, setProblem] = useState('');
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let spec: ChartSpec;
    try {
      spec = JSON.parse(text);
    } catch (error) {
      setProblem((error as Error).message);
      return;
    }
    const next = checkSpec(spec);
    setProblem('');
    setReport(next);
    if (next.errors.length) return;
    const handle = mountSpec(stage.current!, spec);
    return () => handle.destroy();
  }, [text]);

  const lines = report ? [...report.errors.map((e) => `error: ${e}`), ...report.warnings.map((w) => `warning: ${w}`), `summary: ${report.summary}`, report.ok ? 'ok' : 'not ok'] : [];
  return (
    <Stack gap="medium">
      <Textarea label="A chart as JSON" className="code-input" rows={11} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
      {problem && <Alert variant="danger">Not valid JSON: {problem}</Alert>}
      <div ref={stage} />
      <Code block language="text" wrap>{lines.join('\n')}</Code>
    </Stack>
  );
}

export function Agents() {
  return (
    <>
      <Hero contained="medium" size="compact" title="For agents" lede="What a coding agent needs to pick a chart, learn its props and check its own work, and what an app needs to let a model draw one." />
      <Container size="medium">
        <Stack gap="large" className="page">
          <Section title="Point your project at it" rule>
            <Text>This writes the commands below into your project's AGENTS.md or CLAUDE.md.</Text>
            {block('sh', 'npx --no-install ygg-charts init')}
          </Section>
          <Section title="Command line" rule>
            {block('sh', 'ygg-charts docs                             # every chart, one line each\nygg-charts docs Waterfall                   # props and examples\nygg-charts check spec.json                  # does the data fit?\nygg-charts render spec.json -o chart.png    # what does it look like?')}
            <Text>The check runs the real layout with no browser. It reports unknown props, missing keys, and anything the chart would drop, add together or misread, then prints the summary a screen reader would hear and the data as the chart read it.</Text>
          </Section>
          <Section title="Let a model draw" rule>
            <Text>Accept a chart as JSON, check it, send the problems back to the model, and draw it once it passes. A spec is data only, so it cannot run code.</Text>
            {block('ts', "import { checkSpec, mountSpec } from '@mozabes/ygg-charts';\n\nconst report = checkSpec(spec);\nif (report.ok) mountSpec(element, spec);\nelse replyToModel([...report.errors, ...report.warnings]);")}
            <Playground />
          </Section>
          <Section title="Reading material" rule>
            <List items={['AGENTS.md ships in the package: the rules and the loop.', 'CHARTS.md ships too: one line and one example per chart.']} />
            <Text>
              On the web: <Link href="/llms.txt">llms.txt</Link> links a Markdown page per chart, and <Link href="/llms-full.txt">llms-full.txt</Link> holds all of it.
            </Text>
          </Section>
        </Stack>
      </Container>
    </>
  );
}
