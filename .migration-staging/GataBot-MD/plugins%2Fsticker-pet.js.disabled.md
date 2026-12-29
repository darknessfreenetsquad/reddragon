# Quarantined plugin: sticker-pet

Source inspected: `plugins/sticker-pet.js` from the specified GataBot-MD repository.

This plugin creates a pet-effect sticker from an image (or a quoted image). Its implementation uploads the image with `../lib/uploadImage.js`, then requests `https://api.erdwpe.com/api/maker/pet?url=...` and converts the returned result to a sticker. The target project has no compatible `uploadImage` helper. Its local `lib/sticker.js` can make a sticker from an image buffer, but it cannot reproduce the pet transformation. Replacing the feature with plain sticker conversion would change its purpose; retaining the upload flow would disclose user images to an external service.

No runnable plugin was staged. Revisit only after an approved and compatible pet-transformation implementation and image-handling/privacy policy are available. Source aliases are `pet` and `mascota`; they do not match the target's generic sticker command aliases, though this belongs to the broader sticker-creation family.