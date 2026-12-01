import { useLayoutEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

export function ReturnBarcode({ value }) {
  const barcode = useRef(null);

  useLayoutEffect(() => {
    JsBarcode(barcode.current, value, {
      format: 'CODE128',
      width: 3,
      height: 76,
      margin: 30,
      marginTop: 8,
      marginBottom: 8,
      displayValue: false,
    });
  }, [value]);

  return (
    <div className="return-barcode">
      <svg ref={barcode} className="barcode" aria-hidden="true" />
      <span className="muted">מספר להזנה ידנית</span>
      <strong><bdi>{value}</bdi></strong>
    </div>
  );
}
