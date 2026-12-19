let globalToast: any = null

export function setGlobalToast(t: any) {
  globalToast = t
}

export function showErrorToast(summary: string, detail?: string) {
  if (globalToast && typeof globalToast.add === 'function') {
    try {
      globalToast.add({ severity: 'error', summary, detail, life: 5000 })
    } catch (e) {
      // fallback to console if toast fails
      console.error('Failed to show toast', e, summary, detail)
    }
  } else {
    console.error('Toast not initialized:', summary, detail)
  }
}

export function showSuccessToast(summary: string, detail?: string) {
  if (globalToast && typeof globalToast.add === 'function') {
    try {
      globalToast.add({ severity: 'success', summary, detail, life: 4000 })
    } catch (e) {
      // fallback to console if toast fails
      console.error('Failed to show toast', e, summary, detail)
    }
  } else {
    console.log('Toast not initialized:', summary, detail)
  }
}
