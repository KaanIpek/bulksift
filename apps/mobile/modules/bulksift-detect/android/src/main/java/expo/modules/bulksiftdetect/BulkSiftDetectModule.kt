package expo.modules.bulksiftdetect

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.typedarray.Float32Array
import expo.modules.kotlin.typedarray.Float64Array
import expo.modules.kotlin.typedarray.Int32Array
import expo.modules.kotlin.typedarray.Uint8Array
import java.nio.ByteBuffer

/**
 * The native half of card detection, exposed to JavaScript - the Android twin
 * of ios/BulkSiftDetectModule.swift, function for function. `index.ts` is
 * written against one interface and does not know which of the two it got.
 *
 * The buffers are owned by the caller and passed in on every frame, exactly as
 * on iOS: JavaScript allocates them once, and each call lays a direct
 * ByteBuffer over that memory so the C++ reads and writes it in place.
 *
 * This is an accelerator, never a requirement. If the library fails to load,
 * every function answers with the code `index.ts` already treats as "not this
 * time" - a negative number, false, or zero rows - and the engine carries on in
 * TypeScript. A phone that scans slowly is a worse product; a phone that throws
 * on the first frame is not a product.
 */
class BulkSiftDetectModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BulkSiftDetect")

    Function("run") { src: Uint8Array, params: Int32Array, outGray: Float32Array, outMeta: Int32Array, outComps: Int32Array ->
      if (!BulkSiftNative.loaded) return@Function -1
      BulkSiftNative.run(
        src.toDirectBuffer(), src.length,
        params.toDirectBuffer(), params.length,
        outGray.toDirectBuffer(), outGray.length,
        outMeta.toDirectBuffer(), outMeta.length,
        outComps.toDirectBuffer(), outComps.length
      )
    }

    Function("loadIndex") { data: Uint8Array ->
      if (!BulkSiftNative.loaded) return@Function -1
      BulkSiftNative.loadIndex(data.toDirectBuffer(), data.length)
    }

    Function("search") { query: Uint8Array, out4: Int32Array ->
      if (!BulkSiftNative.loaded || out4.length < 4) return@Function false
      BulkSiftNative.search(query.toDirectBuffer(), query.length, out4.toDirectBuffer())
    }

    Function("describe") { src: Uint8Array, params: Int32Array, quad: Float64Array, flipped: Boolean, outDesc: Uint8Array, outStrip: Uint8Array ->
      if (!BulkSiftNative.loaded) return@Function -1
      BulkSiftNative.describe(
        src.toDirectBuffer(), src.length,
        params.toDirectBuffer(), params.length,
        quad.toDirectBuffer(), quad.length,
        flipped,
        outDesc.toDirectBuffer(), outDesc.length,
        outStrip.toDirectBuffer(), outStrip.length
      )
    }

    Function("stripDistance") { row: Int, strip: Uint8Array ->
      if (!BulkSiftNative.loaded) return@Function -1
      BulkSiftNative.stripDistance(row, strip.toDirectBuffer(), strip.length)
    }

    Function("topK") { query: Uint8Array, k: Int, outPairs: Int32Array ->
      if (!BulkSiftNative.loaded) return@Function 0
      BulkSiftNative.topK(query.toDirectBuffer(), query.length, k, outPairs.toDirectBuffer(), outPairs.length)
    }
  }
}

/** The JNI declarations. Lengths are element counts; see bulksift_jni.cpp. */
internal object BulkSiftNative {
  val loaded: Boolean = try {
    System.loadLibrary("bulksiftdetect")
    true
  } catch (e: Throwable) {
    android.util.Log.e("BulkSift", "native detection core did not load; using TypeScript", e)
    false
  }

  external fun run(
    src: ByteBuffer, srcLen: Int,
    params: ByteBuffer, paramCount: Int,
    outGray: ByteBuffer, outGrayLen: Int,
    outMeta: ByteBuffer, outMetaLen: Int,
    outComps: ByteBuffer, outCompsLen: Int
  ): Int

  external fun loadIndex(data: ByteBuffer, len: Int): Int

  external fun search(query: ByteBuffer, queryLen: Int, out4: ByteBuffer): Boolean

  external fun describe(
    src: ByteBuffer, srcLen: Int,
    params: ByteBuffer, paramCount: Int,
    quad: ByteBuffer, quadCount: Int,
    flipped: Boolean,
    outDesc: ByteBuffer, outDescLen: Int,
    outStrip: ByteBuffer, outStripLen: Int
  ): Int

  external fun stripDistance(row: Int, strip: ByteBuffer, stripLen: Int): Int

  external fun topK(query: ByteBuffer, queryLen: Int, k: Int, outPairs: ByteBuffer, outLen: Int): Int
}
