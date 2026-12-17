import api from './api'

const download = async (url, filename) => {
  const response = await api.get(url, { responseType: 'blob' })
  const blobUrl = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = filename
  link.click()
  URL.revokeObjectURL(blobUrl)
}

export const downloadHistoryCsv = () => download('/api/reports/history/csv', 'prediction-history.csv')
export const downloadHistoryPdf = () => download('/api/reports/history/pdf', 'prediction-history.pdf')
export const downloadAdminCsv = () => download('/api/reports/admin/csv', 'admin-predictions.csv')
export const downloadAdminPdf = () => download('/api/reports/admin/pdf', 'admin-predictions.pdf')
