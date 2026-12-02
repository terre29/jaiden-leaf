---
title: Offline First Approach in Mobile App
date: 2026-12-02
tags: [tech, mobile-app-development, ios, android, offline-first]
summary: Offline First Approach on Mobile App development.
---

## The ideas behind Offline First Approach

"Internet connection is not reliable" is a good reason if not the best to start this conversation. Today many of us assume the app is always work, it will always connect to the internet. This is not wrong, many of the modern apps requires an internet connection to work. 

Internet connection is not always availabe and shouldn't be relied on. By shifting the mental mindset of the intended use of app using internet connection, we will see what are the gaps in the normal flow.

This approach also elimenate future questions like. "What the app looks like if the user if offline?" or "What happen if the user tries to save data while offline?". It will answer it's own question. By making the app always on the data will be available to use even if the device is offline.

## How it works

Building offline-first system requires these main components:

### Local Storage

Local storage is the app's on-device database. It acts as both the cache and the **single source of truth**: the UI only reads from it, and network responses are written into it rather than shown directly. This gives users instant access to their data, whether the device is online or not.

The key pattern on both platforms is the same:

1. Define a local model that also tracks its sync state.
2. Have the UI **observe** the local store, so it updates automatically whenever the data changes.
3. Write user changes locally first, then let the sync layer push them later.

**Android Example**: 
```kotlin
enum class SyncStatus { SYNCED, PENDING_CREATE, PENDING_UPDATE, PENDING_DELETE }

@Entity(tableName = "notes")
data class NoteEntity(
    @PrimaryKey val id: String,          // client-generated UUID, so it works offline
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

**iOS Example**: 
```swift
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

    init(id: String = UUID().uuidString,
         title: String,
         content: String,
         updatedAt: Date = .now,
         syncStatus: SyncStatus = .pendingCreate) {
        self.id = id
        self.title = title
        self.content = content
        self.updatedAt = updatedAt
        self.syncStatusRaw = syncStatus.rawValue
    }
}
```
### Repository 
The abstraction between data sources. It manages the logic when to read from local storage, when to sync with the network.

**Android Example:**
```kotlin
class NoteRepository(
    private val dao: NoteDao,
    private val api: NoteApi
) {
    // Read: always from local storage
    val notes: Flow<List<Note>> = dao.observeAll()

    // Write: save locally first, then try to sync
    suspend fun add(title: String) {
        val note = Note(id = UUID.randomUUID().toString(), title = title)
        dao.upsert(note)
        runCatching { api.upload(note) }  // If offline, retry later
    }

    // Sync: pull from network into local storage
    suspend fun refresh() {
        runCatching { api.fetchNotes() }
            .onSuccess { remote -> remote.forEach { dao.upsert(it) } }
        // If offline, keep showing cached data
    }
}
```

**iOS Example**:
```swift
@MainActor
final class NoteRepository {
    private let context: ModelContext
    private let api: NoteAPI

    init(context: ModelContext, api: NoteAPI) {
        self.context = context
        self.api = api
    }

    // Read: always from local storage
    func notes() throws -> [Note] {
        try context.fetch(FetchDescriptor<Note>())
    }

    // Write: save locally first, then try to sync
    func add(title: String) async {
        let note = Note(title: title)
        context.insert(note)
        try? context.save()
        try? await api.upload(note)  // If offline, retry later
    }

    // Sync: pull from network into local storage
    func refresh() async {
        guard let remote = try? await api.fetchNotes() else { return }  // If offline, keep cached data
        remote.forEach { context.insert(Note(id: $0.id, title: $0.title)) }
        try? context.save()
    }
}
```

### Reactive UI
The UI subscribes to local storage instead of fetching data manually. Whenever the data changes, whether from the user or from a background sync, the new value is pushed to the UI and it re-renders automatically.

**Android (Flow + Jetpack Compose) Example:**
```kotlin
// ViewModel: turns the stream into UI state
class NotesViewModel(repo: NoteRepository) : ViewModel() {
    val notes: StateFlow<List<Note>> = repo.notes
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())
}

// UI: subscribes to the state and re-renders on every change
@Composable
fun NotesScreen(viewModel: NotesViewModel) {
    val notes by viewModel.notes.collectAsStateWithLifecycle()

    LazyColumn {
        items(notes) { note -> Text(note.title) }
    }
}
```

**iOS (SwiftData + SwiftUI) Example:**
```swift
struct NotesView: View {
    @Query private var notes: [Note]  // Subscribes to local storage

    var body: some View {
        List(notes) { note in
            Text(note.title)          // Re-renders on every change
        }
    }
}
```

### Connectivity Observer

The connectivity observer watches for changes in network state and starts a sync when the connection comes back. Changes the user made while offline then reach the server without them doing anything.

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

**iOS (NWPathMonitor + AsyncStream) Example:**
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

Conflict can happen when client or clients and server modify the same data. This is common things to happened in mobile application that usually using local storage and server. These are some strategies:

### Last Write Wins

Compare timestamps, the most recent is the winner. It needs accurate time synchronization between server and client.

### Server Wins

Discard local changes, accept changes from server. This works for collaborative scenarios where the latest server state is authoritative.

### Merge

Combine changes, it's more complex but provide the best user experience.