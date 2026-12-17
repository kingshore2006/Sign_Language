import { Skeleton, Typography } from 'antd'

export default function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="glass mt-6 rounded-2xl p-6">
      <Typography.Text type="secondary">{label}</Typography.Text>
      <Skeleton active className="mt-5" paragraph={{ rows: 4 }}/>
    </div>
  )
}
