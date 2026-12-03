import { enforceContract, abstractMethod } from '../support/contracts';

/**
 * PORT — turns a punch list report into a file.
 *
 * The report itself (which items, in what order, with what totals) is decided
 * in the domain — see ReportService and PunchListReport. How it is laid out on
 * paper is an adapter's business: `PdfLibReportRenderer` today, and the same
 * report as a spreadsheet or a server-side job tomorrow is a new adapter and
 * one line in the composition root.
 */
export class ReportRenderer {
  static REQUIRED = ['render'];

  constructor() {
    enforceContract(this, new.target, ReportRenderer);
  }

  /**
   * @param {import('../reports/PunchListReport').PunchListReport} report
   * @param {object} options
   * @param {ArrayBuffer|null} [options.sourceBytes] The drawing set, for
   *        showing where each item is. Never modified.
   * @returns {Promise<{ bytes: Uint8Array, pageCount: number }>}
   */
  async render(report, options) {
    return abstractMethod('ReportRenderer', 'render', report, options);
  }
}
