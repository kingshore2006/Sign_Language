import { Component } from 'react'
import { Button, Result } from 'antd'

export default class AppErrorBoundary extends Component {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return (
        <Result
          status="error"
          title="Workspace unavailable"
          subTitle="The interface encountered an unexpected error. Your saved session and local history are unchanged."
          extra={
            <Button type="primary" onClick={() => window.location.reload()}>
              Reload workspace
            </Button>
          }
        />
      )
    }

    return this.props.children
  }
}
