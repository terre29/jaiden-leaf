---
title: Implementing Drag and Drop in iOS using SwiftUI
date: 2026-12-03
tags: [tech, mobile-app-development, ios]
summary: "How to implement drag and drop in iOS"
---

## Drag and Drop

Drag and drop is probably one of the more popular features. It is intuitive, fun, and feels magical, like we are picking up an object and dropping it somewhere else.

## Implementing Drag and Drop using SwiftUI

Apple has an API for drag and drop in SwiftUI, and it is surprisingly easy to implement. We are going to make a simple product list where each product can be dragged and dropped into a cart.

Here is what we will build:

1. A product list page with two columns
2. A `Product` that can be dragged
3. A drop zone that adds dropped products to the cart
4. A shopping cart page that shows the added products

### Creating the product list page

We are going to create the simple UI first, just a simple list with two columns.

```swift
struct ProductListView: View {

    let columns = [
        GridItem(.flexible(), spacing: 16),
        GridItem(.flexible(), spacing: 16)
    ]

    let items = Array(1...20) // We will replace this later with actual products

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVGrid(columns: columns, spacing: 16) {
                    ForEach(items, id: \.self) { item in
                        // This is where we handle the items
                        Text("Item \(item)")
                    }
                }
            }
            .navigationTitle("Product List")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    // This is where we handle the navigation
                }
            }
        }
    }
}
```

### Creating the object that can be dragged

Of course we need something to drag. In this case, let's create a simple product.

```swift
import SwiftUI
import UniformTypeIdentifiers

struct Product: Identifiable, Transferable, Codable {
    var id: UUID = UUID()
    var name: String
    var price: String
    var imageName: String?

    static var transferRepresentation: some TransferRepresentation {
        CodableRepresentation(contentType: .json)
    }
}
```

The `Transferable` protocol is what lets us move the object from one view to another. It requires

```swift
static var transferRepresentation: some TransferRepresentation
```

which tells SwiftUI what kind of data we are sending. Here we use `CodableRepresentation` with `.json`. Because `Product` is already `Codable`, SwiftUI can encode it to JSON when the drag starts and decode it back into a `Product` when it's dropped. `.json` is a `UTType`, so we also need to import `UniformTypeIdentifiers`.

Then we can create the card:

```swift
struct ProductCard: View {

    let product: Product

    var body: some View {
        VStack(spacing: 8) {
            Image(product.imageName ?? "")
                .resizable()
                .scaledToFit()
                .frame(height: 150)

            Divider()
            Text(product.name)
            Text(product.price)
        }
        .padding(8)
        .contentShape(.rect)
    }
}
```

`.contentShape(.rect)` makes the whole card the touch area, including the empty space, so the user can start dragging from anywhere on the card, not just the image or the text.

### Using real products

Before we make anything draggable, let's replace the placeholder numbers with real products. Instead of creating the data inside the view, the list now receives an array of `Product`:

```swift
struct ProductListView: View {

    let items: [Product]

    // ...
}
```

Then we pass the products in from the app entry point:

```swift
@main struct MyApp: App {

    let products: [Product] = [
        .init(name: "Cool Bottle", price: "Rp. 200.000", imageName: "bottle"),
        .init(name: "Playing Cards", price: "Rp. 200.000", imageName: "cards"),
        .init(name: "Stack of Book", price: "Rp. 200.000", imageName: "book"),
        .init(name: "Camera", price: "Rp. 200.000", imageName: "camera"),
        .init(name: "Fox Mask", price: "Rp. 200.000", imageName: "mask"),
        .init(name: "White Mug", price: "Rp. 200.000", imageName: "mug"),
        .init(name: "Fancy Pen", price: "Rp. 200.000", imageName: "pen")
    ]

    var body: some Scene {
        WindowGroup {
            ProductListView(items: products)
        }
    }
}
```

Because `Product` is `Identifiable`, `ForEach(items)` works without an `id:` parameter.

### Implementing draggable

Implementing draggable is surprisingly simple. We just add `.draggable()` to a view, in this case the `ProductCard`.

```swift
ForEach(items) { item in
    ProductCard(product: item)
        .border(.black, width: 1)
        .padding(8)
        .draggable(item) {
            ProductCard(product: item)
        }
}
```

`.draggable(_:preview:)` takes two things:

- **The value to drag.** This is our `item`. It has to be `Transferable`, which is why we added that conformance to `Product`.
- **A preview.** This is the view that follows the user's finger during the drag. Here we just show the same `ProductCard`, but it can be any view you want.

Run the app and long press a product. The card lifts up and you can drag it around. Nothing happens when you let go yet, because we haven't told SwiftUI where it can be dropped.

### Creating the drop zone

Now we need a place to drop the product. We'll put a drop zone at the bottom of the screen. When the user drags a product over it, it grows to fill the screen so it's an easy target.

First, add two pieces of state to `ProductListView`:

```swift
@State private var addedProduct: [Product] = []
@State private var isDropTargeted: Bool = false

// Height of the drop zone when it's collapsed at the bottom
private let collapsedDropZoneHeight: CGFloat = 100
```

- `addedProduct` holds every product that has been dropped into the cart.
- `isDropTargeted` tells us whether a dragged product is currently over the drop zone.

Next, wrap the `ScrollView` in a `ZStack` and add the drop zone on top of it:

```swift
NavigationStack {
    // ZStack lets the drop zone sit on top of the grid and grow over it
    ZStack(alignment: .bottom) {
        ScrollView {
            LazyVGrid(columns: columns, spacing: 16) {
                ForEach(items) { item in
                    ProductCard(product: item)
                        .border(.black, width: 1)
                        .padding(8)
                        .draggable(item) {
                            ProductCard(product: item)
                        }
                }
            }
        }
        // Keep the last row of products from hiding behind the collapsed drop zone
        .safeAreaPadding(.bottom, collapsedDropZoneHeight)

        Text(isDropTargeted ? "Drop Here" : "Drag Here")
            .frame(maxWidth: .infinity)
            .frame(maxHeight: isDropTargeted ? .infinity : collapsedDropZoneHeight)
            .background(.regularMaterial)
            .contentShape(.rect)
            .dropDestination(for: Product.self) { items, location in
                addedProduct.append(contentsOf: items)
                return true
            } isTargeted: { isTargeted in
                isDropTargeted = isTargeted
            }
    }
    .animation(.spring, value: isDropTargeted)
    // ...
}
```

The important part is `.dropDestination(for:action:isTargeted:)`:

- **`for: Product.self`** tells SwiftUI this view only accepts `Product`. If the user drags something else, like text or an image from another app, the drop zone ignores it.
- **`action`** runs when the user drops. We get an array of `Product` (a drag can carry more than one item) and the drop location. We add the products to `addedProduct` and return `true` to say the drop was accepted.
- **`isTargeted`** is called when a dragged item enters or leaves the drop zone. We store it in `isDropTargeted` so we can change how the drop zone looks.

A few smaller details make it feel nice:

- The drop zone's `maxHeight` changes from `collapsedDropZoneHeight` to `.infinity` when it's targeted, so it grows to fill the screen.
- `.animation(.spring, value: isDropTargeted)` animates that change instead of letting it jump.
- `.background(.regularMaterial)` gives it a blurred background, so the products behind it still show through a little.
- `.safeAreaPadding(.bottom, collapsedDropZoneHeight)` adds space at the bottom of the scroll view so the last row of products isn't stuck behind the drop zone.

### Creating the shopping cart page

Now that products can be dropped, we need a page that shows them. First, a row view for each product in the cart:

```swift
struct ShopingCartList: View {

    var product: Product

    var body: some View {
        HStack {
            Image(product.imageName ?? "")
                .resizable()
                .scaledToFit()
                .frame(width: 100, height: 100)
            Divider()
            VStack(alignment: .leading) {
                Text(product.name)
                Text(product.price)
            }
        }
    }
}
```

Then the cart page itself:

```swift
struct ShopingCartView: View {

    @Binding var shoppingCartList: [Product]

    var body: some View {
        List {
            ForEach(shoppingCartList) { item in
                ShopingCartList(product: item)
            }
            .onDelete(perform: deleteItems)
        }
        .navigationTitle("My Cart")
    }

    private func deleteItems(at offset: IndexSet) {
        shoppingCartList.remove(atOffsets: offset)
    }
}
```

`shoppingCartList` is a `@Binding`, not a `@State`. The cart page doesn't own the data, it borrows `addedProduct` from `ProductListView`. So when the user swipes to delete an item here, the product list sees the change too.

### Connecting the cart to the product list

Finally, let's fill in the toolbar we left empty earlier. We add a cart button that opens `ShopingCartView` and shows how many products are in the cart:

```swift
.toolbar {
    ToolbarItem(placement: .topBarTrailing) {
        NavigationLink {
            ShopingCartView(shoppingCartList: $addedProduct)
        } label: {
            Label("Cart", systemImage: "cart.fill")
                .badge(addedProduct.count)
        }
    }
}
```

The `$` in `$addedProduct` passes a binding to our state, which is what `ShopingCartView` expects. `.badge(addedProduct.count)` shows the number of products on the cart icon, and it updates as soon as a product is dropped.

### The final product list

Putting it all together, here is the complete `ProductListView`:

```swift
struct ProductListView: View {

    let items: [Product]
    @State private var addedProduct: [Product] = []
    @State private var isDropTargeted: Bool = false

    // Height of the drop zone when it's collapsed at the bottom
    private let collapsedDropZoneHeight: CGFloat = 100

    let columns = [
        GridItem(.flexible(), spacing: 16),
        GridItem(.flexible(), spacing: 16)
    ]

    var body: some View {
        NavigationStack {
            // ZStack lets the drop zone sit on top of the grid and grow over it
            ZStack(alignment: .bottom) {
                ScrollView {
                    LazyVGrid(columns: columns, spacing: 16) {
                        ForEach(items) { item in
                            ProductCard(product: item)
                                .border(.black, width: 1)
                                .padding(8)
                                .draggable(item) {
                                    ProductCard(product: item)
                                }
                        }
                    }
                }
                // Keep the last row of products from hiding behind the collapsed drop zone
                .safeAreaPadding(.bottom, collapsedDropZoneHeight)

                Text(isDropTargeted ? "Drop Here" : "Drag Here")
                    .frame(maxWidth: .infinity)
                    .frame(maxHeight: isDropTargeted ? .infinity : collapsedDropZoneHeight)
                    .background(.regularMaterial)
                    .contentShape(.rect)
                    .dropDestination(for: Product.self) { items, location in
                        addedProduct.append(contentsOf: items)
                        return true
                    } isTargeted: { isTargeted in
                        isDropTargeted = isTargeted
                    }
            }
            .animation(.spring, value: isDropTargeted)
            .navigationTitle("Product List")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    NavigationLink {
                        ShopingCartView(shoppingCartList: $addedProduct)
                    } label: {
                        Label("Cart", systemImage: "cart.fill")
                            .badge(addedProduct.count)
                    }
                }
            }
        }
    }
}
```

## Wrapping Up

That's all it takes to build drag and drop in SwiftUI:

1. Make your model conform to **`Transferable`** so SwiftUI knows how to send it.
2. Add **`.draggable()`** to the view you want to pick up.
3. Add **`.dropDestination(for:)`** to the view that should receive it, and use **`isTargeted`** to give the user feedback while they drag.

From here you could try dragging more than one product at a time, letting users drag items out of the cart to remove them, or dropping products into different categories.
