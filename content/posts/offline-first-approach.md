---
title: The Offline-First Approach in Mobile App Development
date: 2026-12-02
tags: [tech, mobile-app-development, ios, android, offline-first]
summary: "How to design and build offline-first mobile apps on iOS and Android using local storage, reactive UIs, and background sync."
---

## The Idea Behind the Offline-First Approach

"Internet connections are unreliable" is the best reason to start this conversation. Today, many of us assume an app will always work and always stay connected. That isn't entirely wrong—most modern apps rely on the internet to deliver their core value.

However, a connection isn't always available, and shouldn't be treated as a guarantee. When we shift our mindset away from assuming constant connectivity, the gaps in a traditional online-only flow immediately stand out.

Adopting an offline-first mindset also eliminates recurring edge-case questions like "What does the app look like when the user goes offline?" or "What happens if the user tries to save data in a tunnel?" When the app treats local data as the default, everything remains fast and usable regardless of network status.

## How It Works

Building an offline-first system comes down to four core components working together:

### Local Storage

Local storage is the app's on-device database. It acts as both the cache and the single source of truth: the UI only reads from it, and network responses are written into it rather than rendered directly. This gives users instant access to their data, whether the device is online or not.

The pattern on both platforms follows the same three rules:

Define a local model that tracks its sync state (including soft deletes like PENDING_DELETE, so the sync engine knows what to delete on the server later before purging it locally).

Have the UI observe the local store, so it updates automatically whenever the data changes.

Write user changes locally first, then let the sync layer push them later.

**Android Example (Room)**:
```kotlin
enum class SyncStatus { SYNCED, PENDING_CREATE, PENDING_UPDATE, PENDING_DELETE }

@Entity(tableName = "notes")
data class NoteEntity(
    @PrimaryKey val id: String,          // Client-generated UUID so creation works offline
    val title: String,
    val content: String,
    val updatedAt: Long,
    val syncStatus: SyncStatus = SyncStatus.PENDING_CREATE
)

class Converters {
    @TypeConverter fun fromStatus(value: SyncStatus): String = value.name
    @TypeConverter fun toStatus(value: String): SyncStatus = SyncStatus.valueOf(value)
}
```

**iOS Example (SwiftData)**:
```swift
enum SyncStatus: String, Codable {
    case synced, pendingCreate, pendingUpdate, pendingDelete
}

@Model
final class Note {
    @Attribute(.unique) var id: String     
    var title: String
    var content: String
    var updatedAt: Date
    var syncStatusRaw: String        

    var syncStatus: SyncStatus {
        get { SyncStatus(rawValue: syncStatusRaw) ?? .synced }
        set { syncStatusRaw = newValue.rawValue }
    }

    init(
        id: String = UUID().uuidString,
        title: String,
        content: String,
        updatedAt: Date = .now,
        syncStatus: SyncStatus = .pendingCreate
    ) {
        self.id = id
        self.title = title
        self.content = content
        self.updatedAt = updatedAt
        self.syncStatusRaw = syncStatus.rawValue
    }
}
```

### Repository

The repository is the abstraction layer between your data sources. It manages when to read from local storage, how to queue offline writes, and when to reconcile changes with the remote API.

**Android Example:**:
```kotlin
class NoteRepository(
    private val dao: NoteDao,
    private val api: NoteApi
) {
    // Read: always observe local storage (excluding soft-deleted items)
    val notes: Flow<List<NoteEntity>> = dao.observeActiveNotes()

    // Write: save locally first, then attempt an immediate sync
    suspend fun add(title: String, content: String) {
        val note = NoteEntity(
            id = UUID.randomUUID().toString(),
            title = title,
            content = content,
            updatedAt = System.currentTimeMillis(),
            syncStatus = SyncStatus.PENDING_CREATE
        )
        dao.upsert(note)
        sync()
    }

    // Sync: push pending local changes, then pull remote updates
    suspend fun sync() {
        runCatching {
            val pending = dao.getPendingNotes()
            pending.forEach { note ->
                when (note.syncStatus) {
                    SyncStatus.PENDING_CREATE, SyncStatus.PENDING_UPDATE -> {
                        api.upsert(note)
                        dao.upsert(note.copy(syncStatus = SyncStatus.SYNCED))
                    }
                    SyncStatus.PENDING_DELETE -> {
                        api.delete(note.id)
                        dao.hardDelete(note.id)
                    }
                    SyncStatus.SYNCED -> Unit
                }
            }

            val remoteNotes = api.fetchNotes()
            remoteNotes.forEach { remote ->
                dao.upsert(remote.copy(syncStatus = SyncStatus.SYNCED))
            }
        }
        // If offline or request fails, pending items stay queued for the next sync
    }
}
```

**iOS Example:**

```swift
@MainActor
final class NoteRepository {
    private let context: ModelContext
    private let api: NoteAPI

    init(context: ModelContext, api: NoteAPI) {
        self.context = context
        self.api = api
    }

    // Write: save locally first, then attempt an immediate sync
    func add(title: String, content: String) async {
        let note = Note(title: title, content: content, syncStatus: .pendingCreate)
        context.insert(note)
        try? context.save()
        await sync()
    }

    // Sync: push pending local changes, then pull remote updates
    func sync() async {
        do {
            let allNotes = try context.fetch(FetchDescriptor<Note>())
            for note in allNotes where note.syncStatus != .synced {
                switch note.syncStatus {
                case .pendingCreate, .pendingUpdate:
                    try await api.upsert(note)
                    note.syncStatus = .synced
                case .pendingDelete:
                    try await api.delete(id: note.id)
                    context.delete(note)
                case .synced:
                    break
                }
            }

            let remoteNotes = try await api.fetchNotes()
            for remote in remoteNotes {
                if let existing = allNotes.first(where: { $0.id == remote.id }) {
                    existing.title = remote.title
                    existing.content = remote.content
                    existing.updatedAt = remote.updatedAt
                    existing.syncStatus = .synced
                } else {
                    context.insert(Note(
                        id: remote.id,
                        title: remote.title,
                        content: remote.content,
                        updatedAt: remote.updatedAt,
                        syncStatus: .synced
                    ))
                }
            }
            try context.save()
        } catch {
            // If offline or request fails, pending items stay queued for the next sync
        }
    }
}
```

### Reactive UI

The UI subscribes directly to local storage instead of manually triggering fetches after every mutation. Whenever data changes—whether from a user edit or a background sync—the new state is pushed to the UI and re-renders automatically. Tracking syncStatus on the model also makes it easy to show subtle indicators (like a pending cloud icon) so users know when their edits are still waiting to upload.

**Android (Flow + Jetpack Compose) Example**:
```kotlin
class NotesViewModel(repo: NoteRepository) : ViewModel() {
    val notes: StateFlow<List<NoteEntity>> = repo.notes
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())
}

@Composable
fun NotesScreen(viewModel: NotesViewModel) {
    val notes by viewModel.notes.collectAsStateWithLifecycle()

    LazyColumn {
        items(notes, key = { it.id }) { note ->
            Text(note.title)
        }
    }
}
```

**iOS (SwiftData + SwiftUI) Example:**
```swift
struct NotesView: View {
    @Query(filter: #Predicate<Note> { $0.syncStatusRaw != "pendingDelete" })
    private var notes: [Note] // Subscribes to active local records

    var body: some View {
        List(notes) { note in
            Text(note.title)     // Re-renders automatically on every change
        }
    }
}
```

### Connectivity Observer & Background Sync

A connectivity observer watches for network state changes and triggers a sync the moment a connection returns, pushing queued changes without requiring any manual refresh from the user.

For changes made right before the user closes the app, pair your foreground observer with OS-level background schedulers—WorkManager on Android and BGTaskScheduler on iOS—so pending queues still flush reliably in the background.

**Android (ConnectivityManager + Flow) Example:**
```kotlin
class ConnectivityObserver(context: Context) {
    private val cm = context.getSystemService(ConnectivityManager::class.java)

    val isOnline: Flow<Boolean> = callbackFlow {
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) { trySend(true) }
            override fun onLost(network: Network) { trySend(false) }
        }
        cm.registerDefaultNetworkCallback(callback)
        awaitClose { cm.unregisterNetworkCallback(callback) }
    }
        .onStart { emit(cm.activeNetwork != null) }
        .distinctUntilChanged()
}

// Trigger sync when connectivity returns
appScope.launch {
    connectivityObserver.isOnline
        .filter { it }
        .collect { repository.sync() }
}
```

**iOS (NWPathMonitor + AsyncStream) Example:**:
```swift
import Network

struct ConnectivityObserver {
    var isOnline: AsyncStream<Bool> {
        AsyncStream { continuation in
            let monitor = NWPathMonitor()
            monitor.pathUpdateHandler = { path in
                continuation.yield(path.status == .satisfied)
            }
            continuation.onTermination = { _ in monitor.cancel() }
            monitor.start(queue: DispatchQueue(label: "ConnectivityObserver"))
        }
    }
}

// Trigger sync when connectivity returns
.task {
    var wasOnline = false
    for await online in ConnectivityObserver().isOnline {
        if online && !wasOnline { await repository.sync() }
        wasOnline = online
    }
}
```

## Conflict Resolution

Conflicts happen when both the client and the server modify the same record while offline. This is an inevitable challenge in mobile apps that combine local persistence with remote sync. Here are the three most common strategies to resolve them:

### Last Write Wins (LWW)

Compare timestamps and keep the most recent update. It is simple to implement, though it requires reliable clock synchronization (typically using server-issued timestamps) so device clock drift doesn't overwrite newer data.

### Server Wins

Discard conflicting local changes and accept the server's version. This works well in multi-user or collaborative environments where the central server holds the authoritative state.

### Merge

Combine changes from both sides—such as merging at the individual field level or using CRDTs (Conflict-Free Replicated Data Types). It is more complex to build, but preserves user work and delivers the best experience.

## Trade-offs and Wrapping Up

Going offline-first isn't free. It introduces real engineering overhead: managing sync queues, handling soft deletes, writing database migrations, and resolving edge-case conflicts. You don't need it for every screen or every product.

However, for core workflows where users create or edit data on the move, treating the network as an enhancement rather than a requirement transforms the user experience. Start with a local single source of truth, make your UI reactive, and let a resilient sync layer handle the rest.