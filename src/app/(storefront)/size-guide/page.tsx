import type { Metadata } from 'next';
import SizeGuideClient from './SizeGuideClient';

export const metadata: Metadata = {
  title: 'Size Guide & Unstitched Yardage | ALNOOR',
  description:
    'Complete ALNOOR size chart in Inches and CM for Women, Men, Kids stitched suits plus full 3-piece unstitched fabric yardage.',
};

export default function SizeGuidePage() {
  return <SizeGuideClient />;
}
