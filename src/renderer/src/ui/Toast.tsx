import { useStore } from '@/state/store'

export function Toast() {
  const toast = useStore((s) => s.toast)
  if (!toast) return null
  return (
    <div className="toast" role="status" key={toast.id}>
      {toast.text}
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action?.run()
            useStore.setState({ toast: null })
          }}
        >
          {toast.action.label}
        </button>
      )}
    </div>
  )
}
