import { useCallback, useState } from 'react';

import { useServices } from '../ServiceContainer';
import { downloadPdf } from './downloadPdf';

/**
 * Makes a punch list report and saves it — see domain/services/ReportService.
 *
 * Says what it is doing while it works: collecting the items reads every
 * sheet, and laying out a page per item with its photos takes long enough on
 * a big set that a button that went quiet would look broken.
 *
 * @returns {{ busy: boolean, message: string|null, error: string|null, generate: (request: object) => Promise<void> }}
 */
export function useReport() {
  const { reports } = useServices();
  const [status, setStatus] = useState({ busy: false, message: null, error: null });

  const generate = useCallback(
    async ({ sourceFile, ...request }) => {
      setStatus({ busy: true, message: 'Reading the drawing set…', error: null });
      try {
        const sourceBytes = sourceFile ? await sourceFile.arrayBuffer() : null;
        const result = await reports.generate({
          ...request,
          sourceBytes,
          onProgress: (done, total) =>
            setStatus({
              busy: true,
              error: null,
              message: done < total ? `Collecting items — sheet ${done} of ${total}…` : 'Laying out the pages and photos…',
            }),
        });

        if (!result.bytes) {
          setStatus({
            busy: false,
            error: null,
            message: 'There are no punch items on this drawing set yet, so there is nothing to report. Drop a pin on a sheet to raise one.',
          });
          return;
        }

        downloadPdf(result.bytes, result.fileName);
        setStatus({
          busy: false,
          error: null,
          message: `Saved ${result.fileName} — ${result.itemCount} item${result.itemCount === 1 ? '' : 's'} on ${result.pageCount} pages.`,
        });
      } catch (cause) {
        setStatus({ busy: false, message: null, error: cause instanceof Error ? cause.message : String(cause) });
      }
    },
    [reports],
  );

  return { ...status, generate };
}
