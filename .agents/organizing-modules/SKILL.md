---
name: organizing-modules
description: "Разделение и перенос модулей между src, electron и shared."
---

- Размещай представление и Jotai в src, управление процессом и хранилище в electron. Для шагов автоматизации смотри electron/automation, для нативных операций — electron/windows.
- В shared выноси общую логику без привязки к Electron, DOM и вводу. Не создавай слои FSD.
- При переносе проверь потребителей и доступность модуля в нужном процессе. Не импортируй main из renderer.
