import { DEFAULT_WORKLOAD_INPUT } from '@/config/cloudwise.config';
import { runCloudWiseEstimate } from '@/lib/engine';
import { AdvisorWorkspace } from '@/components/AdvisorWorkspace';

export default function HomePage() {
  const initialEstimate = runCloudWiseEstimate(DEFAULT_WORKLOAD_INPUT);
  return <AdvisorWorkspace initialEstimate={initialEstimate} />;
}
