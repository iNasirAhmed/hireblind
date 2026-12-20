import { useMemo } from 'react';
import type { Submission } from '@/lib/types';
import { Card, CardHeader } from '@/components/ui/page';
import { ColumnChart } from '@/components/ui/column-chart';

const DAYS = 14;

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
const dayLabel = (date: Date) => date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** Applications received per day over the last two weeks. */
export function ApplicationsChart({ submissions }: { submissions: Pick<Submission, 'receivedAt'>[] }) {
  const days = useMemo(() => {
    const counts = new Map<string, number>();
    for (const submission of submissions) {
      if (!submission.receivedAt) continue;
      const key = dayKey(new Date(submission.receivedAt));
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from({ length: DAYS }, (_, index) => {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - (DAYS - 1 - index));
      return { name: dayLabel(date), value: counts.get(dayKey(date)) ?? 0 };
    });
  }, [submissions]);

  const total = days.reduce((sum, day) => sum + day.value, 0);

  return (
    <Card>
      <CardHeader
        title="Applications"
        description={`Received per day over the last ${DAYS} days.`}
        actions={<p className="text-sm text-muted-foreground"><span className="tabular font-medium text-foreground">{total}</span> in this period</p>}
      />
      <ColumnChart
        columns={days}
        unit={['application', 'applications']}
        label={`Applications received per day, last ${DAYS} days`}
        axisLabels={[days[0].name, days[Math.floor(DAYS / 2)].name, 'Today']}
      />
    </Card>
  );
}
