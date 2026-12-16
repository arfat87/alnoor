'use client';

import Link from 'next/link';
import { useState } from 'react';

type Unit = 'in' | 'cm';

const WOMEN_SIZES = [
  { size: 'S', bustIn: 36, waistIn: 30, hipIn: 39, shirtLenIn: 44, shoulderIn: 14.5 },
  { size: 'M', bustIn: 38, waistIn: 32, hipIn: 41, shirtLenIn: 45, shoulderIn: 15 },
  { size: 'L', bustIn: 40, waistIn: 34, hipIn: 43, shirtLenIn: 45, shoulderIn: 15.5 },
  { size: 'XL', bustIn: 42, waistIn: 36, hipIn: 45, shirtLenIn: 46, shoulderIn: 16 },
  { size: 'XXL', bustIn: 44, waistIn: 38, hipIn: 47, shirtLenIn: 46, shoulderIn: 16.5 },
];

const MEN_SIZES = [
  { size: 'M', chestIn: 40, shoulderIn: 17.5, kurtaLenIn: 41, sleeveIn: 24.5 },
  { size: 'L', chestIn: 42, shoulderIn: 18.25, kurtaLenIn: 42, sleeveIn: 25 },
  { size: 'XL', chestIn: 44, shoulderIn: 19, kurtaLenIn: 43, sleeveIn: 25.5 },
  { size: 'XXL', chestIn: 46, shoulderIn: 19.75, kurtaLenIn: 44, sleeveIn: 26 },
];

const KIDS_SIZES = [
  { size: '4-5Y', chestIn: 25, kurtaLenIn: 23, pyjamaLenIn: 24 },
  { size: '6-7Y', chestIn: 27, kurtaLenIn: 26, pyjamaLenIn: 27 },
  { size: '8-9Y', chestIn: 29, kurtaLenIn: 29, pyjamaLenIn: 30 },
];

function fmtMeasure(inches: number, unit: Unit): string {
  if (unit === 'in') return `${inches}"`;
  return `${Math.round(inches * 2.54 * 10) / 10} cm`;
}

export default function SizeGuideClient() {
  const [unit, setUnit] = useState<Unit>('in');

  return (
    <div className="container" style={{ paddingBlock: '48px 80px', display: 'grid', gap: '36px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px', borderBottom: '1px solid var(--color-border-cream)', paddingBottom: '20px' }}>
        <div>
          <p className="eyebrow">Fit &amp; Measurements</p>
          <h1 className="section-title" style={{ marginTop: '6px' }}>
            ALNOOR Size Guide &amp; Unstitched Yardage
          </h1>
          <p style={{ color: 'var(--color-muted)', marginTop: '6px', maxWidth: '620px' }}>
            Garment measurements below include comfortable Pakistani-style ease. Toggle between Inches and Centimetres.
          </p>
        </div>

        <div className="qty-stepper" role="group" aria-label="Measurement unit toggle">
          <button
            type="button"
            onClick={() => setUnit('in')}
            style={{
              width: 'auto',
              padding: '0 16px',
              backgroundColor: unit === 'in' ? 'var(--color-maroon)' : 'transparent',
              color: unit === 'in' ? 'var(--color-cream)' : 'var(--color-ink)',
            }}
          >
            Inches (in)
          </button>
          <button
            type="button"
            onClick={() => setUnit('cm')}
            style={{
              width: 'auto',
              padding: '0 16px',
              backgroundColor: unit === 'cm' ? 'var(--color-maroon)' : 'transparent',
              color: unit === 'cm' ? 'var(--color-cream)' : 'var(--color-ink)',
            }}
          >
            Centimetres (cm)
          </button>
        </div>
      </div>

      {/* Women's Stitched Suits & Kurtis */}
      <section style={{ display: 'grid', gap: '12px' }}>
        <h2 className="font-display" style={{ fontSize: '30px', color: 'var(--color-maroon)' }}>
          Women&apos;s Stitched Suits &amp; Kurti Sets (Garment Measurements)
        </h2>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Size</th>
                <th>Bust ({unit})</th>
                <th>Waist ({unit})</th>
                <th>Hip ({unit})</th>
                <th>Shoulder ({unit})</th>
                <th>Kurta Length ({unit})</th>
              </tr>
            </thead>
            <tbody>
              {WOMEN_SIZES.map((row) => (
                <tr key={row.size}>
                  <td><strong>{row.size}</strong></td>
                  <td>{fmtMeasure(row.bustIn, unit)}</td>
                  <td>{fmtMeasure(row.waistIn, unit)}</td>
                  <td>{fmtMeasure(row.hipIn, unit)}</td>
                  <td>{fmtMeasure(row.shoulderIn, unit)}</td>
                  <td>{fmtMeasure(row.shirtLenIn, unit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Unstitched Yardage */}
      <section style={{ display: 'grid', gap: '12px' }}>
        <h2 className="font-display" style={{ fontSize: '30px', color: 'var(--color-maroon)' }}>
          Unstitched 3-Piece Suit Yardage &amp; Shawls
        </h2>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Shirt / Kameez Fabric</th>
                <th>Trouser / Shalwar Fabric</th>
                <th>Dupatta / Shawl</th>
                <th>Max Tailored Bust Fit</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Winter Khaddar (3-Pc Unstitched)</strong></td>
                <td>2.50 metres (44&quot; width)</td>
                <td>2.50 metres</td>
                <td>2.40–2.50 metres shawl</td>
                <td>Up to {fmtMeasure(48, unit)}</td>
              </tr>
              <tr>
                <td><strong>Cotton &amp; Swiss Lawn (3-Pc Unstitched)</strong></td>
                <td>2.50 metres (44&quot; width)</td>
                <td>2.50 metres</td>
                <td>2.40 metres lawn/chiffon dupatta</td>
                <td>Up to {fmtMeasure(48, unit)}</td>
              </tr>
              <tr>
                <td><strong>Shawls &amp; Organza Dupattas (Free Size)</strong></td>
                <td>—</td>
                <td>—</td>
                <td>2.40m–2.50m × 1.10m</td>
                <td>Free Size</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Men & Kids */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px' }}>
        <section style={{ display: 'grid', gap: '12px' }}>
          <h2 className="font-display" style={{ fontSize: '26px', color: 'var(--color-maroon)' }}>
            Men&apos;s Kurta Pyjama
          </h2>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Size</th>
                  <th>Chest</th>
                  <th>Shoulder</th>
                  <th>Length</th>
                  <th>Sleeve</th>
                </tr>
              </thead>
              <tbody>
                {MEN_SIZES.map((row) => (
                  <tr key={row.size}>
                    <td><strong>{row.size}</strong></td>
                    <td>{fmtMeasure(row.chestIn, unit)}</td>
                    <td>{fmtMeasure(row.shoulderIn, unit)}</td>
                    <td>{fmtMeasure(row.kurtaLenIn, unit)}</td>
                    <td>{fmtMeasure(row.sleeveIn, unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section style={{ display: 'grid', gap: '12px' }}>
          <h2 className="font-display" style={{ fontSize: '26px', color: 'var(--color-maroon)' }}>
            Boys Festive Kurta Set
          </h2>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Age Size</th>
                  <th>Chest</th>
                  <th>Kurta Length</th>
                  <th>Pyjama Length</th>
                </tr>
              </thead>
              <tbody>
                {KIDS_SIZES.map((row) => (
                  <tr key={row.size}>
                    <td><strong>{row.size}</strong></td>
                    <td>{fmtMeasure(row.chestIn, unit)}</td>
                    <td>{fmtMeasure(row.kurtaLenIn, unit)}</td>
                    <td>{fmtMeasure(row.pyjamaLenIn, unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="alert alert-info" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
        <span>
          Between two sizes on a stitched suit? Choose the larger size—or remember your <strong>first size exchange within 7 days is free</strong>.
        </span>
        <Link href="/returns" className="btn btn-secondary btn-sm">
          Read Exchange Policy
        </Link>
      </div>
    </div>
  );
}
